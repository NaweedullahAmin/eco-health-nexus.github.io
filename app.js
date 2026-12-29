const SUPABASE_URL = 'https://arrbaewqcfcifzrhxikc.supabase.co';
    const SUPABASE_KEY = 'sb_publishable_eyVxqjO1-0x3TAjn98SJmQ_uTsNA0GY';
    let supabaseClient = null;
    let supabaseContentLoaded = false;
    let siteSettings = {
      impact_students: '20+',
      impact_collab: '2',
      opp_email: 'sodes.amin123@gmail.com',
      footer_email: 'sodes.amin123@gmail.com',
      footer_orcid: 'https://orcid.org/0000-0001-7887-4902',
      footer_linkedin: 'https://linkedin.com/in/naweedullah-amin',
      footer_scholar: 'https://scholar.google.com/citations?hl=en&user=BnBhH2oAAAAJ&view_op=list_works&sortby=pubdate',
    };

    function escapeHtml(str) {
      return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function normalizeDigits(str) {
      return String(str == null ? '' : str)
        .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
        .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
    }

    function parseFlexibleDateScore(rawDate, fallbackCreatedAt) {
      const txt = normalizeDigits(rawDate).trim();
      if (txt) {
        const lower = txt.toLowerCase();

        // 1) ISO or YYYY-MM-DD / YYYY/MM/DD
        const isoMatches = [...txt.matchAll(/\b((?:19|20|13|14)\d{2})[-\/.](\d{1,2})[-\/.](\d{1,2})\b/g)];
        if (isoMatches.length) {
          const m = isoMatches[isoMatches.length - 1];
          let y = parseInt(m[1], 10), mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
          if (y >= 1300 && y <= 1499) y += 621;
          return y * 10000 + Math.min(12, Math.max(1, mo)) * 100 + Math.min(31, Math.max(1, d));
        }

        // 2) DD/MM/YYYY or DD-MM-YYYY
        const dmyMatches = [...txt.matchAll(/\b(\d{1,2})[-\/.](\d{1,2})[-\/.]((?:19|20|13|14)\d{2})\b/g)];
        if (dmyMatches.length) {
          const m = dmyMatches[dmyMatches.length - 1];
          let a = parseInt(m[1], 10), b = parseInt(m[2], 10), y = parseInt(m[3], 10);
          let d = a, mo = b;
          if (b > 12 && a <= 12) { mo = a; d = b; }
          if (y >= 1300 && y <= 1499) y += 621;
          return y * 10000 + Math.min(12, Math.max(1, mo)) * 100 + Math.min(31, Math.max(1, d));
        }

        // 3) Month name (English / Dari / Pashto Gregorian & Solar Hijri) + Year (+ optional day)
        const monthMap = [
          [/january|jan\b|جنوری|ژانویه|جنوري/i, 1],
          [/february|feb\b|فبروری|فوریه|فبروري/i, 2],
          [/march|mar\b|مارچ|مارس/i, 3],
          [/april|apr\b|اپریل|آوریل|اپرېل/i, 4],
          [/\bmay\b|می\b|مې/i, 5],
          [/june|jun\b|جون|ژوئن/i, 6],
          [/july|jul\b|جولای|جولائی|جولای/i, 7],
          [/august|aug\b|اگست|آگست|اګست|اوت/i, 8],
          [/september|sep\b|sept\b|سپتمبر|سپټمبر/i, 9],
          [/october|oct\b|اکتوبر|اکتبر|اکتوبر/i, 10],
          [/november|nov\b|نومبر|نوامبر/i, 11],
          [/december|dec\b|دسمبر|دسامبر/i, 12],
          [/حمل|وری/i, 4],
          [/ثور|غویی/i, 5],
          [/جوزا|غبرګولی/i, 6],
          [/سرطان|چنګاښ/i, 7],
          [/اسد|زمری/i, 8],
          [/سنبله|وږی/i, 9],
          [/میزان|تله/i, 10],
          [/عقرب|لړم/i, 11],
          [/قوس|لیندۍ/i, 12],
          [/جدی|مرغومی/i, 1],
          [/دلو|سلواغه/i, 2],
          [/حوت|کب/i, 3],
        ];

        const yearMatches = [...txt.matchAll(/\b((?:19|20|13|14)\d{2})\b/g)];
        if (yearMatches.length) {
          let y = parseInt(yearMatches[yearMatches.length - 1][1], 10);
          if (y >= 1300 && y <= 1499) y += 621;
          let mo = 12;
          // If range like "June 2025 - July 2025", inspect the last segment first
          const seg = lower.split(/[–—-]|to/).pop() || lower;
          let foundMo = false;
          for (const [rx, num] of monthMap) {
            if (rx.test(seg)) { mo = num; foundMo = true; break; }
          }
          if (!foundMo) {
            for (const [rx, num] of monthMap) {
              if (rx.test(lower)) { mo = num; break; }
            }
          }
          const dayMatch = seg.match(/\b([0-2]?\d|3[01])\b/);
          const d = dayMatch ? parseInt(dayMatch[1], 10) : 15;
          return y * 10000 + mo * 100 + Math.min(31, Math.max(1, d));
        }
      }
      if (fallbackCreatedAt) {
        const dt = new Date(fallbackCreatedAt);
        if (!isNaN(dt.getTime())) {
          return dt.getFullYear() * 10000 + (dt.getMonth() + 1) * 100 + dt.getDate();
        }
      }
      return 0;
    }

    function sortItemsByDateDesc(arr, getDateFn) {
      return [...arr].sort((a, b) => {
        const sa = parseFlexibleDateScore(getDateFn(a), a.createdAt);
        const sb = parseFlexibleDateScore(getDateFn(b), b.createdAt);
        if (sb !== sa) return sb - sa;
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tb - ta;
      });
    }

    const NATURE_BG_CONFIG = {
      // Home supports BOTH video (.mp4/.webm) and image URLs!
      // Put a video URL or local .mp4 first to play video, or put image URLs for a photo slideshow.
      home: [],
      // Team uses your uploaded dark curved ribbon image (rename "images (1) (5).jpeg" to "team-banner.jpg" in GitHub)
      // All other tabs use matching dark-abstract curved ribbon artwork with a black shadow zone for golden text.
      about:         '',
      research:      '',
      publications:  '',
      team:          '',
      news:          '',
      gallery:       '',
      certificates:  '',
      opportunities: '',
      guide:         '',
    };

    function getScenicSvgFallback(variant) {
      if (variant === 'home') return '';
      const darkPalettes = {
        team:          { c1: '#0a4f7a', c2: '#052840', edge: '#5cc8ff', glow: '#0f7bb8' },
        about:         { c1: '#8a6412', c2: '#332204', edge: '#f5c542', glow: '#b48318' },
        research:      { c1: '#0b6b58', c2: '#042e26', edge: '#34d399', glow: '#10b981' },
        publications:  { c1: '#1d4ed8', c2: '#0b1e54', edge: '#60a5fa', glow: '#2563eb' },
        news:          { c1: '#0e7490', c2: '#062c38', edge: '#38bdf8', glow: '#06b6d4' },
        gallery:       { c1: '#6d28d9', c2: '#230a4a', edge: '#c084fc', glow: '#8b5cf6' },
        certificates:  { c1: '#b45309', c2: '#3b1803', edge: '#fbbf24', glow: '#d97706' },
        opportunities: { c1: '#0369a1', c2: '#042338', edge: '#7dd3fc', glow: '#0284c7' },
        guide:         { c1: '#0f766e', c2: '#042b28', edge: '#5eead4', glow: '#14b8a6' },
        home:          { c1: '#0d4f6b', c2: '#041a26', edge: '#38bdf8', glow: '#0f766e' },
      };
      const lightPalettes = {
        team:          { c1: '#bae6fd', c2: '#e0f2fe', edge: '#38bdf8', glow: '#7dd3fc' },
        about:         { c1: '#fde68a', c2: '#fef3c7', edge: '#d4af37', glow: '#fcd34d' },
        research:      { c1: '#a7f3d0', c2: '#d1fae5', edge: '#10b981', glow: '#6ee7b7' },
        publications:  { c1: '#bfdbfe', c2: '#dbeafe', edge: '#3b82f6', glow: '#93c5fd' },
        news:          { c1: '#a5f3fc', c2: '#cffafe', edge: '#06b6d4', glow: '#67e8f9' },
        gallery:       { c1: '#ddd6fe', c2: '#ede9fe', edge: '#8b5cf6', glow: '#c4b5fd' },
        certificates:  { c1: '#fed7aa', c2: '#ffedd5', edge: '#f59e0b', glow: '#fdba74' },
        opportunities: { c1: '#bae6fd', c2: '#e0f2fe', edge: '#0284c7', glow: '#7dd3fc' },
        guide:         { c1: '#99f6e4', c2: '#ccfbf1', edge: '#14b8a6', glow: '#5eead4' },
        home:          { c1: '#bae6fd', c2: '#e0f2fe', edge: '#38bdf8', glow: '#7dd3fc' },
      };
      const p = darkPalettes[variant] || darkPalettes.team;
      const lp = lightPalettes[variant] || lightPalettes.team;
      const uid = 'abs_' + (variant || 'team');
      return `
        <svg viewBox="0 0 1200 500" preserveAspectRatio="xMidYMid slice" class="tab-bg-svg-fallback" aria-hidden="true">
          <defs>
            <radialGradient id="${uid}_bg" cx="82%" cy="48%" r="72%">
              <stop offset="0%" stop-color="#262626"/>
              <stop offset="52%" stop-color="#0b0b0b"/>
              <stop offset="100%" stop-color="#000000"/>
            </radialGradient>
            <linearGradient id="${uid}_rib1" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="${p.c2}"/>
              <stop offset="55%" stop-color="${p.c1}"/>
              <stop offset="100%" stop-color="${p.glow}"/>
            </linearGradient>
            <linearGradient id="${uid}_rib2" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="${p.c1}"/>
              <stop offset="65%" stop-color="${p.c2}"/>
              <stop offset="100%" stop-color="#000000"/>
            </linearGradient>
            <radialGradient id="${uid}_lbg" cx="82%" cy="48%" r="74%">
              <stop offset="0%" stop-color="#ffffff"/>
              <stop offset="65%" stop-color="#fcfdff"/>
              <stop offset="100%" stop-color="#f4f8fc"/>
            </radialGradient>
            <linearGradient id="${uid}_lrib1" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="${lp.c2}"/>
              <stop offset="55%" stop-color="${lp.c1}"/>
              <stop offset="100%" stop-color="${lp.glow}"/>
            </linearGradient>
            <linearGradient id="${uid}_lrib2" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="${lp.c1}"/>
              <stop offset="65%" stop-color="${lp.c2}"/>
              <stop offset="100%" stop-color="#ffffff"/>
            </linearGradient>
          </defs>
          <!-- Dark Mode Layer -->
          <g class="banner-svg-dark">
            <rect width="1200" height="500" fill="url(#${uid}_bg)"/>
            <path d="M165,-10 C110,95 145,205 228,255 C315,195 365,95 325,-10 Z" fill="url(#${uid}_rib2)" opacity="0.92"/>
            <path d="M165,-10 C110,95 145,205 228,255 C315,195 365,95 325,-10" fill="none" stroke="${p.edge}" stroke-width="2.5" opacity="0.82"/>
            <path d="M-20,515 L-20,80 C70,130 140,195 228,255 C330,325 360,425 330,515 Z" fill="url(#${uid}_rib1)"/>
            <path d="M228,255 C330,325 360,425 330,515" fill="none" stroke="${p.edge}" stroke-width="3" opacity="0.9"/>
            <rect width="1200" height="500" fill="url(#${uid}_bg)" opacity="0.18"/>
          </g>
          <!-- Light Mode Layer (Clean White + Soft Pastel Ribbon) -->
          <g class="banner-svg-light">
            <rect width="1200" height="500" fill="url(#${uid}_lbg)"/>
            <path d="M165,-10 C110,95 145,205 228,255 C315,195 365,95 325,-10 Z" fill="url(#${uid}_lrib2)" opacity="0.85"/>
            <path d="M165,-10 C110,95 145,205 228,255 C315,195 365,95 325,-10" fill="none" stroke="${lp.edge}" stroke-width="2" opacity="0.55"/>
            <path d="M-20,515 L-20,80 C70,130 140,195 228,255 C330,325 360,425 330,515 Z" fill="url(#${uid}_lrib1)" opacity="0.88"/>
            <path d="M228,255 C330,325 360,425 330,515" fill="none" stroke="${lp.edge}" stroke-width="2.4" opacity="0.65"/>
          </g>
        </svg>
      `;
    }

    function initNatureBackdrops() {
      function normalizeImageUrl(rawUrl) {
        if (!rawUrl || typeof rawUrl !== 'string') return '';
        const pexelsMatch = rawUrl.match(/pexels\.com\/photo\/(?:[^/]*?-)?(\d+)\/?/i);
        if (pexelsMatch) {
          return `https://images.pexels.com/photos/${pexelsMatch[1]}/pexels-photo-${pexelsMatch[1]}.jpeg?auto=compress&cs=tinysrgb&w=1920`;
        }
        return rawUrl.trim();
      }

      function isVideoUrl(url) {
        return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(String(url || '').trim());
      }

      if (!Array.isArray(NATURE_BG_CONFIG.home) || NATURE_BG_CONFIG.home.length === 0) {
        try {
          const cachedBgs = JSON.parse(localStorage.getItem('bhh_home_bgs_v1') || '[]');
          if (Array.isArray(cachedBgs) && cachedBgs.length > 0) {
            NATURE_BG_CONFIG.home = cachedBgs.map((u) => String(u || '').trim()).filter(Boolean);
          }
        } catch (_) {}
      }

      Object.entries(NATURE_BG_CONFIG).forEach(([tabKey, rawVal]) => {
        const container = document.getElementById(`backdrop-${tabKey}`);
        if (!container) return;

        if (Array.isArray(rawVal)) {
          const urls = rawVal.map(normalizeImageUrl).filter(Boolean);
          const videoUrl = urls.find(isVideoUrl);
          const imageUrls = urls.filter((u) => !isVideoUrl(u));
          const posterAttr = imageUrls[0] ? `poster="${escapeHtml(imageUrls[0])}"` : '';

          const slidesHtml = imageUrls.map((url, idx) =>
            `<img src="${escapeHtml(url)}" alt="${tabKey} background ${idx + 1}" class="tab-bg-img home-bg-slide ${idx === 0 ? 'active' : ''}" loading="eager" decoding="async" onerror="this.style.display='none';" />`
          ).join('');

          const videoHtml = videoUrl ? `
            <video
              class="home-bg-video"
              autoplay
              muted
              loop
              playsinline
              preload="auto"
              ${posterAttr}
              onerror="this.style.display='none'"
            >
              <source src="${escapeHtml(videoUrl)}" onerror="this.parentElement.style.display='none'" />
            </video>
          ` : '';

          container.innerHTML = `
            ${slidesHtml}
            ${videoHtml}
            <div class="tab-bg-tint"></div>
          `;
        } else {
          const url = normalizeImageUrl(rawVal);
          const imgHtml = url
            ? `<img src="${escapeHtml(url)}" alt="${tabKey} background" class="tab-bg-img" loading="eager" decoding="async" onerror="this.style.display='none'" />`
            : '';
          container.innerHTML = `
            ${getScenicSvgFallback(tabKey)}
            ${imgHtml}
          `;
        }
      });

      initDiamondSlots();
    }

    let homeBgIdx = 0;
    let homeBgTimer = null;
    function startHomeBgSlideshow() {
      clearInterval(homeBgTimer);
      homeBgTimer = setInterval(() => {
        if (currentTab !== 'home') return;
        const slides = document.querySelectorAll('#backdrop-home .home-bg-slide');
        if (slides.length < 2) return;
        const prev = slides[homeBgIdx];
        homeBgIdx = (homeBgIdx + 1) % slides.length;
        const next = slides[homeBgIdx];
        if (prev) {
          prev.classList.remove('active');
          prev.classList.add('leaving');
          setTimeout(() => prev.classList.remove('leaving'), 1700);
        }
        if (next) {
          next.classList.remove('leaving');
          void next.offsetWidth;
          next.classList.add('active');
        }
      }, 6500);
    }

    const UI_TEXT = {
      en: {
        navSubtitle: 'Kabul University',
        tabs: {
          home: 'Home',
          about: 'About',
          research: 'Current Research',
          publications: 'Publications',
          team: 'Team',
          news: 'News',
          gallery: 'Gallery',
          certificates: 'Certificates',
          opportunities: 'Opportunities',
          guide: 'Learn',
        },
        home: {
          headline: 'Environmental Research in Afghanistan',
          subtitle: 'Bridging science, policy, and community for sustainable environmental solutions',
          ctaResearch: 'Explore Research',
          ctaJoin: 'Join Us',
          ovalTitle: 'Learn',
          ovalSub: 'Read in Learn →',
          newsLabel: 'Latest News',
          readArticle: 'Read Full Article →',
          statsHeading: 'Publications Statistics',
          statTotal: 'Total ',
          statPublished: 'Published',
          statAccepted: 'Accepted',
          statReview: 'Under Review',
          statConf: 'Conference Papers',
          impactActive: 'Active Projects',
          impactProjects: 'Research Projects',
          impactStudents: 'Students Trained',
          impactCollab: 'International Collaborations',
          featuredBadge: 'Featured Research',
          featuredTitle: 'Nanoparticle Ecotoxicology in Aquatic Ecosystems',
          featuredDesc: 'Investigating the environmental impacts and toxicity mechanisms of metal oxide nanoparticles on aquatic organisms, with focus on developmental effects and risk assessment.',
          featuredBtn: 'Learn More →',
          valuesHeading: 'Our Values & Vision',
          valuesSub: 'Guiding principles that drive our research and impact',
          values: [
            { icon: 'fa-flask', title: 'Research Excellence', desc: 'Rigorous, evidence-based scientific inquiry addressing pressing environmental challenges' },
            { icon: 'fa-graduation-cap', title: 'Student Mentorship', desc: 'Training the next generation of environmental scientists and leaders in Afghanistan' },
            { icon: 'fa-handshake', title: 'Collaboration', desc: 'Building partnerships across disciplines and borders to amplify our impact' },
            { icon: 'fa-leaf', title: 'Sustainability', desc: 'Developing solutions that promote environmental health and sustainable development' },
          ],
        },
        banners: {
          about: { kicker: 'Group Structure', title: 'About', lead: 'Organizational chart of our Principal Investigator, Research Assistants, and Undergraduate Students at Kabul University.' },
          research: { kicker: 'Active Studies', title: 'Current Research', lead: 'Verified ecotoxicology, aquaculture water quality, and environmental public health investigations.' },
          publications: { kicker: 'Academic Outputs', title: 'Publications', lead: 'Publications archive of our research group' },
          team: { kicker: 'Our Researchers', title: 'Our Research Team', lead: 'Meet the dedicated researchers behind our environmental health studies at the Faculty of Biology, Kabul University.' },
          news: { kicker: 'Updates', title: 'News & Updates', lead: 'Latest milestones and scientific publications from our research group.' },
          gallery: { kicker: 'Visual Archive', title: 'Research Gallery', lead: 'Laboratory work, team activities, and field data collection moments across our research projects.' },
          certificates: { kicker: 'Honors & Credentials', title: 'Certificates', lead: 'Academic awards, training certificates, and official recognitions earned by our research group.' },
          opportunities: { kicker: 'Join Us', title: 'Research Opportunities', lead: 'Join our team and contribute to cutting-edge environmental health research.' },
          guide: { kicker: 'Knowledge & Insights', title: 'Learn', lead: 'In-depth scientific articles, environmental health explainers, and research guides written by our team.' },
        },
        aboutIntro: {
          badge: 'About BioHealth Hub',
          heading: 'Bridging Biology, Health & Environment',
          p1: 'BioHealth Hub is an active and dynamic research team at Kabul University, founded with the aim of bridging biological sciences, health, and environmental issues. We believe that human health and environmental health are two inseparable parts of a whole, and to achieve a healthier society, environmental challenges must be addressed through a scientific and innovative lens.',
          p2: 'Our team consists of energetic students, researchers, and enthusiasts from Kabul University who continuously strive to identify environmental and public health challenges in society through applied research, and to offer practical, sustainable, and science-based solutions for them.',
          chartTitle: 'Organizational Chart',
        },
        orgChart: {
          rootTitle: 'BioHealth Hub',
          rootSub: 'Department of Zoology, Faculty of Biology • Kabul University',
          tier1: 'Principal Investigator',
          tierAdvisor: 'Academic Advisor',
          tierAdvisors: 'Academic Advisors',
          tier2: 'Research Assistants',
          tier3: 'Undergraduate Students',
          tier4: 'Graduated',
          hint: 'Click any member in the chart to view full biography and details',
          viewInTeam: 'View in Team Tab',
        },
        teamLabels: {
          tier1: 'Principal Investigator',
          tierAdvisor: 'Academic Advisor',
          tierAdvisors: 'Academic Advisors',
          tier2: 'Research Assistants',
          tier3: 'Undergraduate Students',
          tier4: 'Graduated',
          information: 'Information:',
          interests: 'Research Interests:',
          expertise: 'Expertise:',
          skills: 'Research Skills:',
          gradYear: 'Graduation Year:',
          project: 'Final Year Research Project Title:',
          studentProject: 'Final Year Research Project / Ongoing:',
          studentRole: 'Undergraduate Student, Faculty of Biology, Kabul University',
          focus: 'Research Focus:',
          bioTitle: 'Biography',
          skillsTitle: 'Research Expertise & Technical Skills',
          positionsTitle: 'Current Positions',
          committeesTitle: 'Committee Memberships',
          educationTitle: 'Education',
          seeMore: 'See More',
          seeLess: 'See Less',
        },
        researchUI: {
          all: 'All Projects',
          active: 'Current Research Initiatives',
          completed: 'Completed Projects',
          focusArea: 'Focus Area',
          location: 'Location',
          duration: 'Duration',
          methodology: 'Methodology',
          activeBadge: 'Active Project',
          completedBadge: 'Completed',
        },
        pubs: {
          all: 'All',
          published: 'Published',
          accepted: 'Accepted',
          review: 'Under Review',
          conference: 'Conference Papers',
          presented: 'Presented',
          viewDoi: 'View DOI',
          readPaper: 'Read Paper',
          doiPending: 'DOI Pending',
          paperPending: 'Link will be added upon publication.',
          searchPlaceholder: 'Search by title, journal, conference, or date...',
          copyCite: 'Copy Citation',
          citeCopied: 'Citation copied to clipboard!',
          empty: 'No publications currently listed under this status.',
        },
        galleryFilters: {
          all: 'All Photos',
          lab: 'Laboratory Work',
          team: 'Team Activities',
          data: 'Data Collection',
        },
        galleryUI: {
          locationLabel: 'Location',
          topicLabel: 'Topic',
          dateLabel: 'Date',
          photoSlot: 'Upload Photo Here',
          clickZoom: 'View Full Photo',
          emptyCat: 'No photos have been added to this category yet.',
        },
        opp: {
          heading: 'Join Our Research Team',
          sub: 'Explore opportunities to work on impactful environmental research projects',
          benefitsHeading: 'Why Join Our Team?',
          benefitsSub: 'Benefits of working with our research group',
          benefits: [
            { icon: 'fa-microscope', title: 'Hands-on Research', desc: 'Gain practical experience with advanced laboratory equipment and field research methodologies.' },
            { icon: 'fa-users', title: 'Mentorship', desc: 'Receive personalized guidance from experienced researchers and faculty members.' },
            { icon: 'fa-book', title: 'Publication Opportunities', desc: 'Contribute to peer-reviewed publications and present at scientific conferences.' },
            { icon: 'fa-network-wired', title: 'Networking', desc: 'Connect with national and international researchers in environmental science.' },
          ],
          processHeading: 'Application Process',
          processSub: 'How to apply for research positions in our group',
          steps: [
            { num: '1', title: 'Initial Inquiry', desc: 'Send email expressing interest and attach your CV' },
            { num: '2', title: 'Interview', desc: 'Discuss research interests and potential projects' },
            { num: '3', title: 'Project Matching', desc: 'Identify suitable research project based on skills and interests' },
            { num: '4', title: 'Formal Application', desc: 'Complete university application procedures' },
          ],
          applyTitle: 'Ready to Apply?',
          applyDesc: 'Reach out directly to our Principal Investigator by email to express your interest.',
        },
        certsUI: {
          slotLabel: 'Certificate Image Slot',
          hint: 'Place image file here:',
          clickZoom: 'Click to view full size',
          pendingBadge: 'Ready for Image',
          emptyTitle: 'No Certificates Uploaded Yet',
          emptyDesc: 'Certificates and honors will appear here once published from the admin panel.',
        },
        learnUI: {
          kicker: 'Featured Reading',
          totalLabel: 'Articles',
          authorLabel: 'Author',
          dateLabel: 'Date',
          photoHint: 'Photo file:',
          zoomPhoto: 'Enlarge Photo',
          emptyTitle: 'Learn — Ready for Articles',
          emptyDesc: 'Add your first article and photo in learnData to publish it here and display it on the Home showcase.',
          searchPlaceholder: 'Search articles by title, topic, content, or author...',
          noMatchTitle: 'No Matching Articles Found',
          noMatchDesc: 'Try a different keyword or clear the search box to view all articles.',
          clearSearch: 'Clear Search',
          allTab: 'All Articles',
          hotTab: 'HOT',
          hotBadge: 'HOT',
          viewsLabel: 'Views',
          noHotTitle: 'No HOT Articles Yet',
          noHotDesc: 'Important featured articles marked as HOT will appear here.',
        },
        common: {
          readMore: 'Read Full Article →',
          darkToast: 'Dark Mode activated',
          lightToast: 'Light Mode activated',
          copiedToast: 'Copied to clipboard!',
          noEmailToast: 'Contact email not yet added for this member.',
          noLinkToast: 'Profile link not yet added — you can add it inside teamData.',
          footerOrg: 'Department of Zoology, Faculty of Biology • Kabul University',
          footerDesc: 'Advancing environmental health research through interdisciplinary science, education, and community engagement at Kabul University.',
          footerLinks: 'Quick Links',
          footerContact: 'Contact',
          footerAddr: 'Department of Zoology, Faculty of Biology, Kabul University, Kabul, Afghanistan',
          footerCopy: '© Copyright | Website Designer: Sayeed Taha Rasooli',
        },
      },

      da: {
        navSubtitle: 'پوهنتون کابل',
        tabs: {
          home: 'صفحه اصلی',
          about: 'درباره ما',
          research: 'تحقیقات جاری',
          publications: 'انتشارات',
          team: 'تیم ما',
          news: 'اخبار',
          gallery: 'گالری',
          certificates: 'سرتفیکیت‌ها',
          opportunities: 'فرصت‌ها',
          guide: 'آموزش',
        },
        home: {
          headline: 'تحقیقات محیط زیستی در افغانستان',
          subtitle: 'پیوند دادن ساینس، پالیسی و جامعه برای راهکارهای پایدار محیط زیستی',
          ctaResearch: 'مشاهده تحقیقات ما',
          ctaJoin: 'پیوستن به تیم ما',
          ovalTitle: 'آموزش',
          ovalSub: 'مطالعه در بخش آموزش ←',
          newsLabel: 'اخبار تازه',
          readArticle: 'خواندن گزارش کامل ←',
          statsHeading: 'آمار انتشارات',
          statTotal: 'مجموع مقالات',
          statPublished: 'نشر شده',
          statAccepted: 'پذیرفته‌شده',
          statReview: 'در حال ریویو',
          statConf: 'مقالات کنفرانسی',
          impactActive: 'پروژه‌های فعال',
          impactProjects: 'پروژه‌های تحقیقاتی',
          impactStudents: 'محصلین آموزش‌دیده',
          impactCollab: 'همکاری‌های بین‌المللی',
          featuredBadge: 'تحقیق برگزیده',
          featuredTitle: 'ایکوتوکسیکولوژی نانوذرات در اکوسیستم‌های آبی',
          featuredDesc: 'بررسی تأثیرات محیطی و میکانیزم‌های سمیت نانوذرات اکسیدهای فلزی بر موجودات آبی با تمرکز بر اثرات انکشافی و ارزیابی خطر.',
          featuredBtn: 'بیشتر بخوانید ←',
          valuesHeading: 'ارزش‌ها و دیدگاه ما',
          valuesSub: 'اصول رهنمودی که تحقیقات و اثرگذاری ما را هدایت می‌کنند',
          values: [
            { icon: 'fa-flask', title: 'برتری پژوهشی', desc: 'تحقیق علمی دقیق و مبتنی بر شواهد برای حل چالش‌های عاجل محیط زیستی' },
            { icon: 'fa-graduation-cap', title: 'رهنمایی محصلین', desc: 'تربیه نسل آینده پژوهشگران و متخصصان علوم محیطی در افغانستان' },
            { icon: 'fa-handshake', title: 'همکاری علمی', desc: 'ایجاد مشارکت‌های بین‌رشته‌ای و بین‌المللی برای گسترش اثرگذاری علمی' },
            { icon: 'fa-leaf', title: 'پایداری محیطی', desc: 'توسعه راهکارهایی که صحت محیط زیست و انکشاف پایدار را تقویت می‌کنند' },
          ],
        },
        banners: {
          about: { kicker: 'ساختار تشکیلاتی', title: 'درباره ما', lead: 'چارت تشکیلاتی تیم تحقیقاتی شامل استاد رهنما، اسیستانت‌های تحقیق و محصلین پوهنځی بیولوژی پوهنتون کابل.' },
          research: { kicker: 'مطالعات فعال', title: 'تحقیقات جاری', lead: 'مطالعات واقعی ما در بخش ایکوتوکسیکولوژی، کیفیت آب و صحت عامه محیطی.' },
          publications: { kicker: 'دست‌آوردهای علمی', title: 'انتشارات', lead: 'آرشیف انتشارات گروپ تحقیقی ما' },
          team: { kicker: 'اعضای تیم', title: 'تیم تحقیقاتی ما', lead: 'پژوهشگران متعهد در بخش تحقیقات صحت محیطی پوهنځی بیولوژی پوهنتون کابل.' },
          news: { kicker: 'تازه‌ها', title: 'اخبار و تازه‌ها', lead: 'آخرین دست‌آوردها و مقالات منتشرشده گروپ تحقیقاتی ما.' },
          gallery: { kicker: 'آرشیف تصویری', title: 'گالری تحقیقات', lead: 'تصاویر کارهای لابراتواری، فعالیت‌های تیم و جمع‌آوری دیتا در پروژه‌های تحقیقی ما.' },
          certificates: { kicker: 'افتخارات و تقدیرنامه‌ها', title: 'سرتفیکیت‌ها', lead: 'تقدیرنامه‌ها، تصدیق‌نامه‌های علمی و سرتفیکیت‌های آموزشی اعضای گروپ تحقیقاتی ما.' },
          opportunities: { kicker: 'همکاری با ما', title: 'فرصت‌های تحقیقاتی', lead: 'به تیم ما بپیوندید و در پروژه‌های پیشرفته صحت محیطی سهم بگیرید.' },
          guide: { kicker: 'دانش و آموزش علمی', title: 'آموزش (Learn)', lead: 'مقالات آموزشی، مطالب علمی صحت محیطی و رهنمودهای پژوهشی نگاشته‌شده توسط اعضای گروپ ما.' },
        },
        aboutIntro: {
          badge: 'درباره BioHealth Hub',
          heading: 'پیوند علوم بیولوژیکی، صحت و محیط زیست',
          p1: 'BioHealth Hub یک گروپ تحقیقاتی فعال و پویا در پوهنتون کابل است که با هدف پیوند دادن علوم بیولوژیکی، صحت و مسائل محیط زیستی بنیان‌گذاری شده است. ما باور داریم که صحت انسان و صحت محیط زیست دو بخش جدایی‌ناپذیر از یک کل هستند و برای دستیابی به یک جامعه صحتمندتر، باید چالش‌های محیط زیستی را با دیدگاه علمی و نوآورانه بررسی کرد.',
          p2: 'گروپ ما متشکل از محصلین پرتلاش، پژوهشگران و علاقه‌مندان علوم در پوهنتون کابل است که همواره تلاش می‌کنند از طریق تحقیقات کاربردی، چالش‌های محیط زیستی و صحت عامه در جامعه را شناسایی کرده و راهکارهای عملی، پایدار و مبتنی بر علم برای آن‌ها ارائه دهند.',
          chartTitle: 'چارت تشکیلاتی',
        },
        orgChart: {
          rootTitle: 'BioHealth Hub',
          rootSub: 'دیپارتمنت زولوژی، پوهنځی بیولوژی • پوهنتون کابل',
          tier1: 'مسؤول تحقیق (Principal Investigator)',
          tierAdvisor: 'مشاور اکادمیک (Academic Advisor)',
          tierAdvisors: 'مشاورین اکادمیک (Academic Advisors)',
          tier2: 'اسیستانت‌های تحقیق',
          tier3: 'محصلین دوره لیسانس',
          tier4: 'فارغ‌شدگان',
          hint: 'برای مشاهده بیوگرافی و جزئیات کامل هر عضو، روی نام او کلیک کنید',
          viewInTeam: 'مشاهده در تب تیم ما',
        },
        teamLabels: {
          tier1: 'مسؤول تحقیق (Principal Investigator)',
          tierAdvisor: 'مشاور اکادمیک (Academic Advisor)',
          tierAdvisors: 'مشاورین اکادمیک (Academic Advisors)',
          tier2: 'اسیستانت‌های تحقیق',
          tier3: 'محصلین دوره لیسانس',
          tier4: 'فارغ‌شدگان',
          information: 'معلومات:',
          interests: 'علاقه‌مندی‌های پژوهشی:',
          expertise: 'تخصص‌ها:',
          skills: 'مهارت‌های پژوهشی:',
          gradYear: 'سال فراغت:',
          project: 'عنوان پروژه تحقیقاتی سال آخر:',
          studentProject: 'پروژه تحصیلی سال آخر / در حال کار:',
          studentRole: 'محصل در پوهنځی بیولوژی پوهنتون کابل',
          focus: 'محور پژوهش:',
          bioTitle: 'معرفی و سوابق علمی',
          skillsTitle: 'تخصص‌های پژوهشی و مهارت‌های تخنیکی',
          positionsTitle: 'مسؤولیت‌های فعلی',
          committeesTitle: 'عضویت در کمیته‌ها',
          educationTitle: 'تحصیلات',
          seeMore: 'مشاهده بیشتر',
          seeLess: 'نمایش کمتر',
        },
        researchUI: {
          all: 'همه پروژه‌ها',
          active: 'پروژه‌های تحقیقاتی فعال',
          completed: 'پروژه‌های تکمیل‌شده',
          focusArea: 'بخش تمرکز',
          location: 'موقعیت',
          duration: 'مدت زمان',
          methodology: 'روش تحقیق',
          activeBadge: 'پروژه فعال',
          completedBadge: 'تکمیل‌شده',
        },
        pubs: {
          all: 'همه',
          published: 'نشر شده',
          accepted: 'پذیرفته‌شده',
          review: 'در حال ریویو',
          conference: 'مقالات کنفرانسی',
          presented: 'ارائه‌شده',
          viewDoi: 'مشاهده DOI',
          readPaper: 'خواندن مقاله',
          doiPending: 'در انتظار DOI',
          paperPending: 'لینک مقاله پس از نشر نهایی اضافه می‌شود.',
          searchPlaceholder: 'جستجو بر اساس عنوان، ژورنال، کنفرانس یا تاریخ...',
          copyCite: 'کاپی رفرنس',
          citeCopied: 'رفرنس مقاله کاپی شد!',
          empty: 'فعلاً مقاله‌ای در این بخش ثبت نشده است.',
        },
        galleryFilters: {
          all: 'همه بخش‌ها',
          lab: 'کارهای لابراتواری',
          team: 'فعالیت‌های تیم',
          data: 'جمع‌آوری دیتا',
        },
        galleryUI: {
          locationLabel: 'موقعیت',
          topicLabel: 'موضوع',
          dateLabel: 'تاریخ',
          photoSlot: 'جای تصویر گالری',
          clickZoom: 'مشاهده کامل تصویر',
          emptyCat: 'فعلاً تصویری در این بخش ثبت نشده است.',
        },
        opp: {
          heading: 'به تیم تحقیقاتی ما بپیوندید',
          sub: 'فرصت‌های کار روی پروژه‌های اثرگذار محیط زیستی را بررسی کنید',
          benefitsHeading: 'چرا به تیم ما بپیوندید؟',
          benefitsSub: 'مزایای همکاری با گروپ تحقیقاتی ما',
          benefits: [
            { icon: 'fa-microscope', title: 'تحقیق عملی', desc: 'کسب تجربه عملی با تجهیزات پیشرفته لابراتواری و روش‌های تحقیق میدانی.' },
            { icon: 'fa-users', title: 'رهنمایی علمی', desc: 'دریافت مشوره و رهنمایی مستقیم از پژوهشگران و استادان مجرب پوهنتون.' },
            { icon: 'fa-book', title: 'فرصت نشر مقاله', desc: 'سهم‌گیری در نگارش مقالات علمی معتبر و ارائه در کنفرانس‌ها.' },
            { icon: 'fa-network-wired', title: 'شبکه‌سازی علمی', desc: 'ارتباط با پژوهشگران ملی و بین‌المللی در بخش علوم محیط زیست.' },
          ],
          processHeading: 'مراحل درخواست',
          processSub: 'چگونگی ارائه درخواست برای همکاری در گروپ تحقیقاتی ما',
          steps: [
            { num: '۱', title: 'تماس اولیه', desc: 'ارسال ایمیل ابراز علاقه‌مندی همراه با خلص سوانح (CV)' },
            { num: '۲', title: 'مصاحبه علمی', desc: 'گفتگو پیرامون علاقه‌مندی‌های پژوهشی و پروژه‌های ممکن' },
            { num: '۳', title: 'تطبیق پروژه', desc: 'انتخاب پروژه تحقیقاتی مناسب بر اساس مهارت‌ها و علاقه' },
            { num: '۴', title: 'درخواست رسمی', desc: 'تکمیل مراحل رسمی ثبت در پوهنتون' },
          ],
          applyTitle: 'آماده درخواست هستید؟',
          applyDesc: 'برای ابراز علاقه‌مندی مستقیماً از طریق آیکون ایمیل با استاد مسؤول در تماس شوید.',
        },
        certsUI: {
          slotLabel: 'جای تصویر سرتفیکیت',
          hint: 'نام فایل تصویر در فولدر:',
          clickZoom: 'برای بزرگ‌نمایی کلیک کنید',
          pendingBadge: 'آماده برای افزودن عکس',
          emptyTitle: 'فعلاً هیچ سرتفیکیتی ثبت نشده است',
          emptyDesc: 'به‌محض آپلود سرتفیکیت‌های جدید از طریق پنل مدیریت، به‌صورت خودکار اینجا نمایش داده می‌شوند.',
        },
        learnUI: {
          kicker: 'مطالب آموزشی',
          totalLabel: 'مطلب آموزشی',
          authorLabel: 'نویسنده',
          dateLabel: 'تاریخ',
          photoHint: 'فایل تصویر:',
          zoomPhoto: 'بزرگ‌نمایی عکس',
          emptyTitle: 'بخش آموزش آماده نشر است',
          emptyDesc: 'اولین مطلب و عکس خود را در learnData اضافه کنید تا اینجا و در سه مربع صفحه اصلی نمایش داده شود.',
          searchPlaceholder: 'جستجوی مقالات بر اساس عنوان، موضوع، متن یا نویسنده...',
          noMatchTitle: 'هیچ مقاله‌ای با این عبارت یافت نشد',
          noMatchDesc: 'واژه دیگری را جستجو کنید یا جستجو را پاک نمایید تا تمام مقالات نمایش داده شوند.',
          clearSearch: 'پاک کردن جستجو',
          allTab: 'همه مطالب',
          hotTab: 'HOT',
          hotBadge: 'HOT',
          viewsLabel: 'بازدید',
          noHotTitle: 'فعلاً مطلبی در بخش HOT ثبت نشده است',
          noHotDesc: 'موضوعات مهم و برگزیده‌ای که در بخش HOT اضافه شوند، اینجا نمایش داده می‌شوند.',
        },
        common: {
          readMore: 'خواندن گزارش کامل ←',
          darkToast: 'حالت شب فعال شد',
          lightToast: 'حالت روز فعال شد',
          copiedToast: 'کاپی شد!',
          noEmailToast: 'آدرس ایمیل برای این عضو هنوز ثبت نشده است.',
          noLinkToast: 'لینک پروفایل هنوز ثبت نشده است — می‌توانید در بخش teamData اضافه کنید.',
          footerOrg: 'دیپارتمنت زولوژی، پوهنځی بیولوژی • پوهنتون کابل',
          footerDesc: 'پیشبرد تحقیقات صحت محیطی از طریق ساینس بین‌رشته‌ای، آموزش و مشارکت اجتماعی در پوهنتون کابل.',
          footerLinks: 'لینک‌های سریع',
          footerContact: 'تماس',
          footerAddr: 'دیپارتمنت زولوژی، پوهنځی بیولوژی، پوهنتون کابل، کابل، افغانستان',
          footerCopy: '© کاپی‌رایت | دیزاین‌کننده ویب‌سایت: سید طها رسولی',
        },
      },

      ps: {
        navSubtitle: 'کابل پوهنتون',
        tabs: {
          home: 'کور پاڼه',
          about: 'زموږ په اړه',
          research: 'روانې څېړنې',
          publications: 'خپرونې',
          team: 'زموږ ټیم',
          news: 'خبرونه',
          gallery: 'ګالري',
          certificates: 'سرتیفیکیټونه',
          opportunities: 'فرصتونه',
          guide: 'زده‌کړه',
        },
        home: {
          headline: 'په افغانستان کې چاپیریالي څېړنې',
          subtitle: 'د پایښت لرونکو چاپیریالي حل‌لارو لپاره د ساینس، پالیسۍ او ټولنې نښلول',
          ctaResearch: 'زموږ څېړنې وګورئ',
          ctaJoin: 'زموږ ټیم سره یوځای شئ',
          ovalTitle: 'زده‌کړه',
          ovalSub: 'په زده‌کړه کې ولولئ ←',
          newsLabel: 'تازه خبرونه',
          readArticle: 'بشپړه مقاله ولولئ ←',
          statsHeading: 'د خپرونو احصایه',
          statTotal: 'ټولې مقالې',
          statPublished: 'خپرې شوې',
          statAccepted: 'منل شوې',
          statReview: 'تر ارزونې لاندې',
          statConf: 'کنفرانسي مقالې',
          impactActive: 'فعالې پروژې',
          impactProjects: 'څېړنیزې پروژې',
          impactStudents: 'روزول شوي محصلین',
          impactCollab: 'نړیوالې همکارۍ',
          featuredBadge: 'غوره څېړنه',
          featuredTitle: 'په اوبو ایکوسیستمونو کې د نانوذراتو ایکوتوکسیکولوژي',
          featuredDesc: 'پر اوبو ژوندیو موجوداتو د فلزي اکساید نانوذراتو د چاپیریالي اغېزو، زهرجنو میکانیزمونو او د خطر ارزونې مطالعه.',
          featuredBtn: 'نور ولولئ ←',
          valuesHeading: 'زموږ ارزښتونه او لیدلوری',
          valuesSub: 'هغه لارښود اصول چې زموږ څېړنې او اغېز رهبري کوي',
          values: [
            { icon: 'fa-flask', title: 'څېړنیز غوره والی', desc: 'د جدي چاپیریالي ننګونو حل لپاره دقیقې او پر شواهدو ولاړې علمي څېړنې' },
            { icon: 'fa-graduation-cap', title: 'د محصلینو لارښوونه', desc: 'په افغانستان کې د چاپیریالي علومو د راتلونکي نسل روزنه' },
            { icon: 'fa-handshake', title: 'علمي همکاري', desc: 'د علمي اغېز پراخولو لپاره د بېلابېلو څانګو او نړیوالو شراکتونو جوړول' },
            { icon: 'fa-leaf', title: 'چاپیریالي پایښت', desc: 'د داسې حل‌لارو رامنځته کول چې چاپیریالي روغتیا او پایښت پیاوړی کوي' },
          ],
        },
        banners: {
          about: { kicker: 'تشکیلاتي جوړښت', title: 'زموږ په اړه', lead: 'د کابل پوهنتون بیولوژي پوهنځي کې زموږ د څېړنیز ټیم تشکیلاتي چارت.' },
          research: { kicker: 'روانې مطالعې', title: 'روانې څېړنې', lead: 'د ایکوتوکسیکولوژۍ، اوبو کیفیت او عامه چاپیریالي روغتیا اصلي څېړنې.' },
          publications: { kicker: 'علمي خپرونې', title: 'خپرونې', lead: 'زموږ د څېړنیزې ډلې د خپرونو آرشیف' },
          team: { kicker: 'زموږ څېړونکي', title: 'زموږ څېړنیز ټیم', lead: 'د کابل پوهنتون بیولوژي پوهنځي کې د چاپیریالي روغتیا ژمن څېړونکي.' },
          news: { kicker: 'تازه راپورونه', title: 'خبرونه او پرمختګونه', lead: 'زموږ د څېړنیزې ډلې وروستي علمي پرمختګونه او خپرونې.' },
          gallery: { kicker: 'انځوریز آرشیف', title: 'د څېړنو ګالري', lead: 'د لابراتواري کارونو، د ټیم فعالیتونو او د معلوماتو راټولولو انځورونه.' },
          certificates: { kicker: 'ویاړونه او سندونه', title: 'سرتیفیکیټونه', lead: 'زموږ د څېړنیزې ډلې علمي ستاینلیکونه، روزنیز سندونه او سرتیفیکیټونه.' },
          opportunities: { kicker: 'له موږ سره یوځای شئ', title: 'څېړنیز فرصتونه', lead: 'زموږ ټیم سره یوځای شئ او په اغېزمنو چاپیریالي څېړنو کې ونډه واخلئ.' },
          guide: { kicker: 'علمي زده‌کړه او مقالې', title: 'زده‌کړه (Learn)', lead: 'د چاپیریالي روغتیا، اوبو کیفیت او څېړنې اړوند بشپړې علمي او روزنیزې لیکنې.' },
        },
        aboutIntro: {
          badge: 'د BioHealth Hub په اړه',
          heading: 'د بیولوژي، روغتیا او چاپیریال نښلول',
          p1: 'BioHealth Hub په کابل پوهنتون کې یوه فعاله او خوځنده څېړنیزه ډله ده چې د بیولوژیکي علومو، روغتیا او چاپیریالي مسایلو د نښلولو په موخه رامنځته شوې ده. موږ باور لرو چې د انسان روغتیا او د چاپیریال روغتیا د یوې بشپړې ټولګې دوه نه بېلېدونکې برخې دي، او د یوې روغې ټولنې د لرلو لپاره باید چاپیریالي ننګونې په علمي او نوښتګر نظر حل شي.',
          p2: 'زموږ ټیم د کابل پوهنتون له هڅاندو محصلینو، څېړونکو او د ساینس له مینه والو جوړ دی چې په دوامداره توګه هڅه کوي د تطبیقي څېړنو له لارې په ټولنه کې چاپیریالي او د عامې روغتیا ننګونې وپېژني او ورته عملي، پایښت لرونکې او پر ساینس ولاړې حل‌لارې وړاندې کړي.',
          chartTitle: 'تشکیلاتي چارت',
        },
        orgChart: {
          rootTitle: 'BioHealth Hub',
          rootSub: 'د زولوژۍ څانګه، د بیولوژۍ پوهنځی • کابل پوهنتون',
          tier1: 'اصلي څېړونکی (Principal Investigator)',
          tierAdvisor: 'اکاډمیک سلاکار (Academic Advisor)',
          tierAdvisors: 'اکاډمیک سلاکاران (Academic Advisors)',
          tier2: 'د څېړنې مرستیالان',
          tier3: 'د لېسانس محصلین',
          tier4: 'فارغ شوي',
          hint: 'د بشپړ ژوندلیک او جزئیاتو لیدلو لپاره پر هر غړي کلیک وکړئ',
          viewInTeam: 'په ټیم برخه کې وګورئ',
        },
        teamLabels: {
          tier1: 'اصلي څېړونکی (Principal Investigator)',
          tierAdvisor: 'اکاډمیک سلاکار (Academic Advisor)',
          tierAdvisors: 'اکاډمیک سلاکاران (Academic Advisors)',
          tier2: 'د څېړنې مرستیالان',
          tier3: 'د لېسانس محصلین',
          tier4: 'فارغ شوي',
          information: 'معلومات:',
          interests: 'د څېړنې علاقه‌مندۍ:',
          expertise: 'تخصصونه:',
          skills: 'د څېړنې مهارتونه:',
          gradYear: 'د فراغت کال:',
          project: 'د وروستي کال د څېړنیزې پروژې سرلیک:',
          studentProject: 'د وروستي کال څېړنیزه پروژه / روانه:',
          studentRole: 'د کابل پوهنتون د بیولوژۍ پوهنځي محصل',
          focus: 'د څېړنې محور:',
          bioTitle: 'ژوندلیک او علمي شالید',
          skillsTitle: 'څېړنیز تخصص او تخنیکي مهارتونه',
          positionsTitle: 'اوسني مسؤلیتونه',
          committeesTitle: 'د کمېټو غړیتوب',
          educationTitle: 'زده‌کړې',
          seeMore: 'نور وګورئ',
          seeLess: 'کم وګورئ',
        },
        researchUI: {
          all: 'ټولې پروژې',
          active: 'روانې څېړنیزې پروژې',
          completed: 'بشپړې شوې پروژې',
          focusArea: 'د تمرکز ساحه',
          location: 'موقعیت',
          duration: 'موده',
          methodology: 'د څېړنې مېتودولوژي',
          activeBadge: 'فعاله پروژه',
          completedBadge: 'بشپړه شوې',
        },
        pubs: {
          all: 'ټولې',
          published: 'خپرې شوې',
          accepted: 'منل شوې',
          review: 'تر ارزونې لاندې',
          conference: 'کنفرانسي مقالې',
          presented: 'وړاندې شوې',
          viewDoi: 'DOI وګورئ',
          readPaper: 'مقاله ولولئ',
          doiPending: 'DOI ته انتظار',
          paperPending: 'د مقالې لینک له خپرېدو وروسته زیاتېږي.',
          searchPlaceholder: 'د سرلیک، ژورنال، کنفرانس یا نېټې له مخې لټون...',
          copyCite: 'رفرنس کاپي',
          citeCopied: 'د مقالې رفرنس کاپي شو!',
          empty: 'اوسمهال په دې برخه کې کومه مقاله نشته.',
        },
        galleryFilters: {
          all: 'ټولې برخې',
          lab: 'لابراتواري کارونه',
          team: 'د ټیم فعالیتونه',
          data: 'د معلوماتو راټولول',
        },
        galleryUI: {
          locationLabel: 'موقعیت',
          topicLabel: 'موضوع',
          dateLabel: 'نېټه',
          photoSlot: 'د انځور ځای',
          clickZoom: 'بشپړ انځور وګورئ',
          emptyCat: 'اوسمهال په دې برخه کې کوم انځور نشته.',
        },
        opp: {
          heading: 'زموږ څېړنیز ټیم سره یوځای شئ',
          sub: 'په اغېزمنو چاپیریالي څېړنیزو پروژو کې د کار فرصتونه وپلټئ',
          benefitsHeading: 'ولې زموږ ټیم سره یوځای شئ؟',
          benefitsSub: 'زموږ له څېړنیزې ډلې سره د کار ګټې',
          benefits: [
            { icon: 'fa-microscope', title: 'عملي څېړنه', desc: 'له پرمختللو لابراتواري وسایلو او ساحوي څېړنو سره عملي تجربه ترلاسه کړئ.' },
            { icon: 'fa-users', title: 'علمي لارښوونه', desc: 'د پوهنتون له تجربه لرونکو استادانو او څېړونکو مستقیمه لارښوونه ترلاسه کړئ.' },
            { icon: 'fa-book', title: 'د خپرولو فرصتونه', desc: 'په علمي ژورنالونو کې د مقالو خپرولو او کنفرانسونو کې برخه واخلئ.' },
            { icon: 'fa-network-wired', title: 'علمي اړیکې', desc: 'د چاپیریالي علومو ملي او نړیوالو څېړونکو سره اړیکه ونیسئ.' },
          ],
          processHeading: 'د غوښتنلیک پړاوونه',
          processSub: 'زموږ په ډله کې د څېړنیزې همکارۍ د غوښتنې طریقه',
          steps: [
            { num: '۱', title: 'لومړنۍ اړیکه', desc: 'برېښنالیک واستوئ او خپله خلص سوانح (CV) ورسره ضمیمه کړئ' },
            { num: '۲', title: 'مرکه', desc: 'د څېړنیزو علاقه‌مندیو او احتمالي پروژو په اړه خبرې' },
            { num: '۳', title: 'د پروژې ټاکل', desc: 'د مهارتونو او علاقې پر بنسټ د مناسبې پروژې غوره کول' },
            { num: '۴', title: 'رسمي غوښتنلیک', desc: 'د پوهنتون رسمي پړاوونه بشپړول' },
          ],
          applyTitle: 'غوښتنې ته چمتو یاست؟',
          applyDesc: 'د خپلې علاقې څرګندولو لپاره د لاندې برېښنالیک آیکون له لارې مستقیم اړیکه ونیسئ.',
        },
        certsUI: {
          slotLabel: 'د سرتیفیکیټ انځور ځای',
          hint: 'په فولډر کې د انځور نوم:',
          clickZoom: 'د لوی لیدلو لپاره کلیک وکړئ',
          pendingBadge: 'انځور ته چمتو',
          emptyTitle: 'تر اوسه کوم سرتیفیکیټ نه دی ثبت شوی',
          emptyDesc: 'کله چې د مدیریت له پنل څخه نوي سرتیفیکیټونه پورته شي، په اتومات ډول دلته ښکاري.',
        },
        learnUI: {
          kicker: 'روزنیز مطالب',
          totalLabel: 'مقالې',
          authorLabel: 'لیکوال',
          dateLabel: 'نېټه',
          photoHint: 'د انځور فایل:',
          zoomPhoto: 'انځور لوی کړئ',
          emptyTitle: 'د زده‌کړې برخه چمتو ده',
          emptyDesc: 'خپله لومړۍ لیکنه او انځور په learnData کې زیات کړئ.',
          searchPlaceholder: 'د سرلیک، موضوع، متن یا لیکوال له مخې مقالې ولټوئ...',
          noMatchTitle: 'له دې لټون سره کومه مقاله ونه موندل شوه',
          noMatchDesc: 'بله کلمه ولټوئ یا لټون پاک کړئ ترڅو ټولې مقالې وګورئ.',
          clearSearch: 'لټون پاکول',
          allTab: 'ټولې مقالې',
          hotTab: 'HOT',
          hotBadge: 'HOT',
          viewsLabel: 'لیدنې',
          noHotTitle: 'تر اوسه په HOT برخه کې کومه مقاله نشته',
          noHotDesc: 'هغه مهم موضوعات چې په HOT کې زیات شي، دلته به ښکاره شي.',
        },
        common: {
          readMore: 'بشپړه مقاله ولولئ ←',
          darkToast: 'د شپې حالت فعال شو',
          lightToast: 'د ورځې حالت فعال شو',
          copiedToast: 'کاپي شو!',
          noEmailToast: 'د دې غړي برېښنالیک لا نه دی ثبت شوی.',
          noLinkToast: 'د پروفایل لینک لا نه دی ثبت شوی — په teamData کې یې زیاتولی شئ.',
          footerOrg: 'د زولوژۍ څانګه، د بیولوژۍ پوهنځی • کابل پوهنتون',
          footerDesc: 'په کابل پوهنتون کې د ساینس، زده‌کړې او ټولنیز ګډون له لارې د چاپیریالي روغتیا څېړنو پرمختګ.',
          footerLinks: 'چټک لینکونه',
          footerContact: 'اړیکه',
          footerAddr: 'د زولوژۍ څانګه، د بیولوژۍ پوهنځی، کابل پوهنتون، کابل، افغانستان',
          footerCopy: '© کاپي‌رایټ | د ویب‌سایټ ډیزاینر: سید طها رسولی',
        },
      },
    };

    // === LIVE SUPABASE-ONLY STATE (NO HARDCODED/SAMPLE DATA DISPLAYED WHILE LOADING) ===
    let publicationsData = [];
    let newsData = [];
    let teamData = { lead: null, advisors: [], assistants: [], students: [], graduates: [] };
    let researchData = [];
    let galleryData = [];
    let learnData = [];
    let certificatesData = [];

    const dataLoadState = {
      publications: 'loading',
      research: 'loading',
      team: 'loading',
      news: 'loading',
      gallery: 'loading',
      learn: 'loading',
      certificates: 'loading',
      settings: 'loading',
    };

    const BHH_CACHE_PREFIX = 'bhh_live_cache_v3_';
    const LEARN_PAGE_SIZE = 5;
    const GALLERY_PAGE_SIZE = 6;
    const CERTS_PAGE_SIZE = 9;
    const NEWS_PAGE_SIZE = 8;
    const PUBS_PAGE_SIZE = 12;

    let learnVisibleCount = LEARN_PAGE_SIZE;
    let galleryVisibleCount = GALLERY_PAGE_SIZE;
    let certsVisibleCount = CERTS_PAGE_SIZE;
    let newsVisibleCount = NEWS_PAGE_SIZE;
    let pubsVisibleCount = PUBS_PAGE_SIZE;
    let currentLearnFilter = 'all';
    let hotLearnIdsFallback = [];
    let learnViewObserver = null;
    const LEARN_VIEW_DELTAS_KEY = 'bhh_learn_view_deltas_v1';
    const LEARN_VIEW_SESSION_KEY = 'bhh_learn_viewed_sess_v1';

    function getLearnViewDeltas() {
      try { return JSON.parse(localStorage.getItem(LEARN_VIEW_DELTAS_KEY) || '{}') || {}; } catch (_) { return {}; }
    }
    function saveLearnViewDelta(id, nextDelta) {
      try {
        const map = getLearnViewDeltas();
        map[id] = nextDelta;
        localStorage.setItem(LEARN_VIEW_DELTAS_KEY, JSON.stringify(map));
      } catch (_) {}
    }
    function getSessionViewedLearnSet() {
      try {
        const arr = JSON.parse(sessionStorage.getItem(LEARN_VIEW_SESSION_KEY) || '[]');
        return new Set(Array.isArray(arr) ? arr : []);
      } catch (_) { return new Set(); }
    }
    function markSessionViewedLearn(id) {
      try {
        const set = getSessionViewedLearnSet();
        set.add(String(id));
        sessionStorage.setItem(LEARN_VIEW_SESSION_KEY, JSON.stringify([...set]));
      } catch (_) {}
    }
    function hashStringTiny(str) {
      const s = String(str || '');
      let h = 2166136261;
      for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return Math.abs(h);
    }
    function assignLearnInitialViews(sortedNewestFirst) {
      const n = sortedNewestFirst.length;
      const deltas = getLearnViewDeltas();
      sortedNewestFirst.forEach((item, idx) => {
        const idStr = String(item.id || idx);
        const hasDb = item.hasDbViews === true || (typeof item.dbViews === 'number' && item.dbViews > 0);
        if (hasDb) {
          item.displayViews = Math.max(0, Number(item.dbViews) || 0);
        } else {
          const h = hashStringTiny(idStr);
          const ageRatio = n > 1 ? (idx / (n - 1)) : 0.35;
          const jitter = (h % 19) - 9;
          const seededBase = Math.max(201, Math.min(415, Math.round(209 + ageRatio * 194 + jitter)));
          const localDelta = Number(deltas[idStr]) || 0;
          item.displayViews = seededBase + localDelta;
        }
      });
    }
    function isLearnItemHot(item) {
      if (!item) return false;
      if (item.isHot === true) return true;
      return Array.isArray(hotLearnIdsFallback) && hotLearnIdsFallback.includes(String(item.id));
    }
    function setLearnFilter(mode) {
      currentLearnFilter = mode === 'hot' ? 'hot' : 'all';
      learnVisibleCount = LEARN_PAGE_SIZE;
      renderGuidePlaceholder();
      ensureDynamicTranslationsForLang(currentLang);
    }
    function recordLearnArticleView(articleId) {
      const idStr = String(articleId || '');
      if (!idStr) return;
      const viewed = getSessionViewedLearnSet();
      if (viewed.has(idStr)) return;
      markSessionViewedLearn(idStr);

      const item = learnData.find((x) => String(x.id) === idStr);
      if (!item) return;

      const hasDb = item.hasDbViews === true || (typeof item.dbViews === 'number' && item.dbViews > 0);
      if (hasDb) {
        const nextVal = Math.max(0, Number(item.dbViews) || 0) + 1;
        item.dbViews = nextVal;
        item.displayViews = nextVal;
      } else {
        const deltas = getLearnViewDeltas();
        const nextDelta = (Number(deltas[idStr]) || 0) + 1;
        saveLearnViewDelta(idStr, nextDelta);
        item.displayViews = (typeof item.displayViews === 'number' ? item.displayViews : 0) + 1;
      }

      const numEl = document.getElementById(`learn-views-num-${idStr}`);
      if (numEl) {
        numEl.textContent = String(item.displayViews);
        const pill = numEl.closest('.learn-views-pill');
        if (pill) {
          pill.classList.add('view-bumped');
          setTimeout(() => pill.classList.remove('view-bumped'), 900);
        }
      }

      if (supabaseClient && typeof supabaseClient.rpc === 'function') {
        supabaseClient.rpc('increment_learn_view', { p_article_id: idStr }).then(({ data, error }) => {
          if (!error && typeof data === 'number' && data >= 0) {
            item.hasDbViews = true;
            item.dbViews = data;
            item.displayViews = data;
            if (numEl) numEl.textContent = String(data);
            saveTableCache('learn', learnData);
          }
        }).catch(() => {});
      }
    }
    function setupLearnViewObserver() {
      if (learnViewObserver) {
        try { learnViewObserver.disconnect(); } catch (_) {}
        learnViewObserver = null;
      }
      if (currentTab !== 'guide' || typeof IntersectionObserver === 'undefined') return;
      const targets = document.querySelectorAll('#guide-placeholder [data-learn-view-id]');
      if (!targets.length) return;
      const timers = new Map();
      learnViewObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          const el = entry.target;
          const id = el.getAttribute('data-learn-view-id');
          if (!id) return;
          if (entry.isIntersecting) {
            if (!timers.has(id)) {
              const tmr = setTimeout(() => {
                timers.delete(id);
                recordLearnArticleView(id);
                if (learnViewObserver) learnViewObserver.unobserve(el);
              }, 550);
              timers.set(id, tmr);
            }
          } else if (timers.has(id)) {
            clearTimeout(timers.get(id));
            timers.delete(id);
          }
        });
      }, { threshold: 0.18 });
      targets.forEach((el) => learnViewObserver.observe(el));
    }

    function getUiLoadingStrings() {
      if (currentLang === 'da') {
        return {
          loading: 'در حال بارگذاری...',
          loadingSub: 'لطفاً چند لحظه صبر کنید تا معلومات اصلی از سرور بارگذاری شود',
          errorTitle: 'اتصال با سرور برقرار نشد',
          errorSub: 'ممکن است انترنت شما ضعیف یا قطع باشد. لطفاً دوباره امتحان کنید.',
          retry: 'تلاش دوباره',
          loadMore: 'مشاهده موارد بیشتر',
          remaining: 'باقی‌مانده',
          showing: 'نمایش',
          of: 'از',
        };
      }
      if (currentLang === 'ps') {
        return {
          loading: 'بارېږي...',
          loadingSub: 'مهرباني وکړئ لږ انتظار وکړئ ترڅو اصلي معلومات له سرور څخه پورته شي',
          errorTitle: 'له سرور سره اړیکه ونه نیول شوه',
          errorSub: 'کېدای شي ستاسو انټرنېټ کمزوری یا پرې وي. مهرباني وکړئ بیا هڅه وکړئ.',
          retry: 'بیا هڅه وکړئ',
          loadMore: 'نور مطالب وګورئ',
          remaining: 'پاتې',
          showing: 'ښودنه',
          of: 'له',
        };
      }
      return {
        loading: 'Loading...',
        loadingSub: 'Please wait while live content loads',
        errorTitle: 'Could not load content',
        errorSub: 'Your connection may be slow or offline. Please try again.',
        retry: 'Try Again',
        loadMore: 'Load More',
        remaining: 'remaining',
        showing: 'Showing',
        of: 'of',
      };
    }

    function renderLoadingBox(colSpanClass = '') {
      const s = getUiLoadingStrings();
      return `
        <div class="${colSpanClass} max-w-xl mx-auto w-full rounded-3xl p-10 sm:p-12 bg-white/95 dark:bg-navy-850 border border-gold-500/35 shadow-lg text-center space-y-4">
          <div class="w-12 h-12 mx-auto rounded-full border-[3px] border-gold-500/25 border-t-gold-500 animate-spin"></div>
          <div class="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">${s.loading}</div>
          <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400">${s.loadingSub}</p>
        </div>
      `;
    }

    function renderErrorRetryBox(colSpanClass = '') {
      const s = getUiLoadingStrings();
      return `
        <div class="${colSpanClass} max-w-xl mx-auto w-full rounded-3xl p-10 sm:p-12 bg-white/95 dark:bg-navy-850 border border-gold-500/35 shadow-lg text-center space-y-4">
          <div class="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <i class="fas fa-wifi text-2xl"></i>
          </div>
          <div class="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">${s.errorTitle}</div>
          <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400">${s.errorSub}</p>
          <button type="button" onclick="retrySupabaseLoad()" class="px-6 py-2.5 rounded-full text-xs font-extrabold bg-sapphire-700 text-white hover:bg-gold-500 hover:text-slate-950 transition shadow inline-flex items-center gap-2">
            <i class="fas fa-rotate-right text-xs"></i>
            <span>${s.retry}</span>
          </button>
        </div>
      `;
    }

    function renderLoadMoreButton(fnName, shownCount, totalCount, colSpanClass = '') {
      const remaining = totalCount - shownCount;
      if (remaining <= 0) return '';
      const s = getUiLoadingStrings();
      return `
        <div class="${colSpanClass} pt-4 flex flex-col items-center gap-2.5">
          <button
            type="button"
            onclick="${fnName}()"
            class="px-7 py-3 rounded-full text-xs sm:text-sm font-extrabold bg-gradient-to-r from-sapphire-700 to-sapphire-600 text-white border border-gold-400/70 hover:from-gold-500 hover:to-gold-400 hover:text-slate-950 shadow-lg transition-all duration-200 inline-flex items-center gap-2.5"
          >
            <i class="fas fa-plus-circle text-xs"></i>
            <span>${s.loadMore}</span>
            <span class="px-2.5 py-0.5 rounded-full text-[11px] bg-black/20">(${remaining} ${s.remaining})</span>
          </button>
          <span class="text-[11px] font-bold text-slate-500 dark:text-slate-400">${s.showing} ${shownCount} ${s.of} ${totalCount}</span>
        </div>
      `;
    }

    function loadMoreLearn() {
      learnVisibleCount += LEARN_PAGE_SIZE;
      renderGuidePlaceholder();
      ensureDynamicTranslationsForLang(currentLang);
    }
    function loadMoreGallery() {
      galleryVisibleCount += GALLERY_PAGE_SIZE;
      renderGallery();
      ensureDynamicTranslationsForLang(currentLang);
    }
    function loadMoreCerts() {
      certsVisibleCount += CERTS_PAGE_SIZE;
      renderCertificates();
      ensureDynamicTranslationsForLang(currentLang);
    }
    function loadMoreNews() {
      newsVisibleCount += NEWS_PAGE_SIZE;
      renderNews();
      ensureDynamicTranslationsForLang(currentLang);
    }
    function loadMorePubs() {
      pubsVisibleCount += PUBS_PAGE_SIZE;
      renderPublications();
    }

    function saveTableCache(key, data) {
      try {
        localStorage.setItem(BHH_CACHE_PREFIX + key, JSON.stringify({ t: Date.now(), d: data }));
      } catch (_) {}
    }

    function readTableCache(key) {
      try {
        const raw = localStorage.getItem(BHH_CACHE_PREFIX + key);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && 'd' in parsed) return parsed.d;
      } catch (_) {}
      return null;
    }

    function applySiteSettingsObject(s) {
      if (!s || typeof s !== 'object') return false;
      let needsBgRefresh = false;
      if (Array.isArray(s.home_backgrounds)) {
        const cleanBgs = s.home_backgrounds.map((u) => String(u || '').trim()).filter(Boolean);
        try {
          if (cleanBgs.length > 0) {
            localStorage.setItem('bhh_home_bgs_v1', JSON.stringify(cleanBgs));
          } else {
            localStorage.removeItem('bhh_home_bgs_v1');
          }
        } catch (_) {}
        if (JSON.stringify(cleanBgs) !== JSON.stringify(NATURE_BG_CONFIG.home)) {
          NATURE_BG_CONFIG.home = cleanBgs;
          needsBgRefresh = true;
        }
      }
      if (s.impact_students) siteSettings.impact_students = s.impact_students;
      if (s.impact_collab) siteSettings.impact_collab = s.impact_collab;
      if (s.opp_email) siteSettings.opp_email = s.opp_email;
      if (s.footer_email !== undefined) siteSettings.footer_email = s.footer_email;
      if (s.footer_orcid !== undefined) siteSettings.footer_orcid = s.footer_orcid;
      if (s.footer_linkedin !== undefined) siteSettings.footer_linkedin = s.footer_linkedin;
      if (s.footer_scholar !== undefined) siteSettings.footer_scholar = s.footer_scholar;
      if (Array.isArray(s.hot_learn_ids)) hotLearnIdsFallback = s.hot_learn_ids.map((x) => String(x));

      applyI18nOverride(UI_TEXT, 'home.headline', s.hero_headline);
      applyI18nOverride(UI_TEXT, 'home.subtitle', s.hero_subtitle);
      applyI18nOverride(UI_TEXT, 'home.featuredTitle', s.featured_title);
      applyI18nOverride(UI_TEXT, 'home.featuredDesc', s.featured_desc);
      applyI18nOverride(UI_TEXT, 'aboutIntro.heading', s.about_heading);
      applyI18nOverride(UI_TEXT, 'aboutIntro.p1', s.about_p1);
      applyI18nOverride(UI_TEXT, 'aboutIntro.p2', s.about_p2);
      applyI18nOverride(UI_TEXT, 'opp.heading', s.opp_heading);
      applyI18nOverride(UI_TEXT, 'opp.sub', s.opp_sub);
      applyI18nOverride(UI_TEXT, 'common.footerCopy', s.footer_copy);
      return needsBgRefresh;
    }

    function hydrateCachedDataForCurrentTab() {
      const cachedSettings = readTableCache('settings');
      if (cachedSettings) {
        applySiteSettingsObject(cachedSettings);
        dataLoadState.settings = 'ready';
      }

      if (currentTab === 'home') {
        const cNews = readTableCache('news');
        if (Array.isArray(cNews)) { newsData = cNews; dataLoadState.news = 'ready'; }
        const cLearn = readTableCache('learn_lite') || readTableCache('learn');
        if (Array.isArray(cLearn)) { learnData = cLearn; dataLoadState.learn = 'ready'; }
        const cPubs = readTableCache('publications') || readTableCache('pubs_lite');
        if (Array.isArray(cPubs)) { publicationsData = cPubs; dataLoadState.publications = 'ready'; }
        const cRes = readTableCache('research') || readTableCache('research_lite');
        if (Array.isArray(cRes)) { researchData = cRes; dataLoadState.research = 'ready'; }
      } else if (currentTab === 'guide') {
        const cLearn = readTableCache('learn');
        if (Array.isArray(cLearn)) { learnData = cLearn; dataLoadState.learn = 'ready'; }
      } else if (currentTab === 'gallery') {
        const cGal = readTableCache('gallery');
        if (Array.isArray(cGal)) { galleryData = cGal; dataLoadState.gallery = 'ready'; }
      } else if (currentTab === 'certificates') {
        const cCert = readTableCache('certificates');
        if (Array.isArray(cCert)) { certificatesData = cCert; dataLoadState.certificates = 'ready'; }
      } else if (currentTab === 'news') {
        const cNews = readTableCache('news');
        if (Array.isArray(cNews)) { newsData = cNews; dataLoadState.news = 'ready'; }
      } else if (currentTab === 'publications') {
        const cPubs = readTableCache('publications');
        if (Array.isArray(cPubs)) { publicationsData = cPubs; dataLoadState.publications = 'ready'; }
      } else if (currentTab === 'research') {
        const cRes = readTableCache('research');
        if (Array.isArray(cRes)) { researchData = cRes; dataLoadState.research = 'ready'; }
      } else if (currentTab === 'team' || currentTab === 'about') {
        const cTeam = readTableCache('team');
        if (cTeam && typeof cTeam === 'object' && ('lead' in cTeam)) {
          teamData = {
            lead: cTeam.lead || null,
            advisors: Array.isArray(cTeam.advisors) ? cTeam.advisors : [],
            assistants: Array.isArray(cTeam.assistants) ? cTeam.assistants : [],
            students: Array.isArray(cTeam.students) ? cTeam.students : [],
            graduates: Array.isArray(cTeam.graduates) ? cTeam.graduates : [],
          };
          dataLoadState.team = 'ready';
        }
      }
    }

    function getNeededTablesForTab(tab) {
      switch (tab) {
        case 'home': return ['settings', 'news', 'learn', 'publications', 'research'];
        case 'guide': return ['settings', 'learn'];
        case 'gallery': return ['settings', 'gallery'];
        case 'certificates': return ['settings', 'certificates'];
        case 'news': return ['settings', 'news'];
        case 'publications': return ['settings', 'publications'];
        case 'research': return ['settings', 'research'];
        case 'team':
        case 'about': return ['settings', 'team'];
        case 'opportunities': return ['settings'];
        default: return ['settings'];
      }
    }

    function retrySupabaseLoad() {
      getNeededTablesForTab(currentTab).forEach((k) => {
        if (dataLoadState[k] === 'error') dataLoadState[k] = 'loading';
      });
      renderAll();
      supabaseContentLoaded = false;
      scheduleSupabaseSync(true);
    }

    function injectPerfStyles() {
      if (document.getElementById('bhh-perf-style')) return;
      const st = document.createElement('style');
      st.id = 'bhh-perf-style';
      st.textContent = `
        .learn-card-shell,
        #gallery-grid > article,
        #certs-grid > article,
        #publications-list > article,
        #news-grid > article {
          content-visibility: auto;
          contain-intrinsic-size: auto 380px;
        }
      `;
      document.head.appendChild(st);
    }

    /* Archived static defaults (disabled so only real Supabase data is ever displayed):
    let publicationsData = [

      {
        id: 'pub-plastic-2026',
        category: 'Peer-Reviewed Journal Article',
        year: 'July 2026',
        sortOrder: 202611,
        status: 'published',
        title: 'Plastic Pollution Management in Kabul: University Students’ Attitudes, Behaviors, and Implications for Health and the Environment',
        journal: 'Discover Sustainability',
        doi: 'https://doi.org/10.1007/s43621-026-04220-7',
        citation: 'Plastic Pollution Management in Kabul: University Students’ Attitudes, Behaviors, and Implications for Health and the Environment. Discover Sustainability (2026). https://doi.org/10.1007/s43621-026-04220-7',
      },
      {
        id: 'pub-1',
        category: 'Peer-Reviewed Journal Article',
        year: 'March 2026',
        status: 'published',
        title: 'Comparative assessment of water quality and rainbow trout performance between inflow and culture pond sites at Qargha Fish Farm, Afghanistan',
        journal: 'BMC Agriculture',
        doi: 'https://doi.org/10.1186/s44399-026-00036-y',
        citation: 'Comparative assessment of water quality and rainbow trout performance between inflow and culture pond sites at Qargha Fish Farm, Afghanistan. BMC Agriculture (March 2026). https://doi.org/10.1186/s44399-026-00036-y',
      },
      {
        id: 'pub-2',
        category: 'Peer-Reviewed Journal Article',
        year: 'March 2026',
        status: 'published',
        title: 'Hydrogeochemical Assessment of Arsenic and Physicochemical Contaminations in Groundwater Wells in Kabul, Afghanistan',
        journal: 'Journal of Natural Science Review',
        doi: 'https://doi.org/10.62810/jnsr.v4i1.372',
        citation: 'Hydrogeochemical Assessment of Arsenic and Physicochemical Contaminations in Groundwater Wells in Kabul, Afghanistan. Journal of Natural Science Review (March 2026). https://doi.org/10.62810/jnsr.v4i1.372',
      },
      {
        id: 'pub-3',
        category: 'Peer-Reviewed Journal Article',
        year: 'January 2026',
        status: 'published',
        title: 'The Dual Role of Environment and Particle Characteristics in Shaping Nanoplastics Toxicity and Fate',
        journal: 'Journal of Natural Sciences - Kabul University',
        doi: 'https://jns.edu.af/jns/article/view/511',
        citation: 'The Dual Role of Environment and Particle Characteristics in Shaping Nanoplastics Toxicity and Fate. Journal of Natural Sciences - Kabul University (January 2026). https://jns.edu.af/jns/article/view/511',
      },
      {
        id: 'pub-4',
        category: 'Peer-Reviewed Journal Article',
        year: 'September 2025',
        status: 'published',
        title: 'Zinc Sulfate Monohydrate (ZnSO₄·H₂O) Toxicity in Medaka Embryos: Impacts of Water Type on Lethal Concentration',
        journal: 'Journal of Natural Science Review',
        doi: 'https://doi.org/10.62810/jnsr.v3i3.268',
        citation: 'Zinc Sulfate Monohydrate (ZnSO₄·H₂O) Toxicity in Medaka Embryos: Impacts of Water Type on Lethal Concentration. Journal of Natural Science Review (September 2025). https://doi.org/10.62810/jnsr.v3i3.268',
      },
      {
        id: 'pub-5',
        category: 'Peer-Reviewed Journal Article',
        year: 'September 2025',
        status: 'published',
        title: 'The Effects of Pre-Composting Subjected to Black Soldier Fly Larvae Digestion on Agri-Food Waste Recovery Properties',
        journal: 'Pertanika Journal of Science & Technology',
        doi: 'https://doi.org/10.47836/pjst.33.6.06',
        citation: 'The Effects of Pre-Composting Subjected to Black Soldier Fly Larvae Digestion on Agri-Food Waste Recovery Properties. Pertanika Journal of Science & Technology (September 2025). https://doi.org/10.47836/pjst.33.6.06',
      },
      {
        id: 'pub-6',
        category: 'Peer-Reviewed Journal Article',
        year: 'July 2025',
        status: 'published',
        title: 'Salinity as a Shield: How Elevated Salinity Mitigates ZnO Nanoparticle Toxicity in Javanese Medaka (Oryzias javanicus) Embryos',
        journal: 'Environmental Toxicology and Chemistry',
        doi: 'https://doi.org/10.1093/etojnl/vgaf174',
        citation: 'Salinity as a Shield: How Elevated Salinity Mitigates ZnO Nanoparticle Toxicity in Javanese Medaka (Oryzias javanicus) Embryos. Environmental Toxicology and Chemistry (July 2025). https://doi.org/10.1093/etojnl/vgaf174',
      },
      {
        id: 'pub-7',
        category: 'Peer-Reviewed Journal Article',
        year: 'May 2025',
        status: 'published',
        title: 'Copper Oxide-based Nanoparticles in Agro-Nanotechnology: Advances and Applications for Sustainable Farming',
        journal: 'Agriculture & Food Security',
        doi: 'https://doi.org/10.1186/s40066-025-00530-7',
        citation: 'Copper Oxide-based Nanoparticles in Agro-Nanotechnology: Advances and Applications for Sustainable Farming. Agriculture & Food Security (May 2025). https://doi.org/10.1186/s40066-025-00530-7',
      },
      {
        id: 'pub-8',
        category: 'Peer-Reviewed Journal Article',
        year: 'March 2025',
        status: 'published',
        title: 'Environmental Fate and Toxicity of Zinc Oxide Nanoparticles in Aquatic Ecosystems: A Comprehensive Review',
        journal: 'Journal of Natural Science Review',
        doi: 'https://doi.org/10.62810/jnsr.v3i1.103',
        citation: 'Environmental Fate and Toxicity of Zinc Oxide Nanoparticles in Aquatic Ecosystems: A Comprehensive Review. Journal of Natural Science Review (March 2025). https://doi.org/10.62810/jnsr.v3i1.103',
      },
      {
        id: 'pub-9',
        category: 'Peer-Reviewed Journal Article',
        year: 'October 2024',
        status: 'published',
        title: 'Dehydrated Food Waste and Leftover for Trench Composting',
        journal: 'Pertanika Journal of Science and Technology',
        doi: 'https://doi.org/10.47836/pjst.32.6.22',
        citation: 'Dehydrated Food Waste and Leftover for Trench Composting. Pertanika Journal of Science and Technology (October 2024). https://doi.org/10.47836/pjst.32.6.22',
      },
      {
        id: 'pub-10',
        category: 'Peer-Reviewed Journal Article',
        year: 'May 2024',
        status: 'published',
        title: 'Developmental Toxicity of Zinc Oxide Nanoparticles on the Early Life Stage of Java Medaka (Oryzias javanicus Bleekr, 1856)',
        journal: 'Pertanika Journal of Tropical Agricultural Science',
        doi: 'https://doi.org/10.47836/pjtas.47.2.16',
        citation: 'Developmental Toxicity of Zinc Oxide Nanoparticles on the Early Life Stage of Java Medaka (Oryzias javanicus Bleekr, 1856). Pertanika Journal of Tropical Agricultural Science (May 2024). https://doi.org/10.47836/pjtas.47.2.16',
      },
      {
        id: 'pub-11',
        category: 'Peer-Reviewed Journal Article',
        year: 'July 2021',
        status: 'published',
        title: 'Toxicity of Zinc Oxide Nanoparticles on the Embryo of Javanese medaka (Oryzias javanicus Bleeker, 1856): A Comparative Study',
        journal: 'Animals',
        doi: 'https://doi.org/10.3390/ani11082170',
        citation: 'Toxicity of Zinc Oxide Nanoparticles on the Embryo of Javanese medaka (Oryzias javanicus Bleeker, 1856): A Comparative Study. Animals (July 2021). https://doi.org/10.3390/ani11082170',
      },

      {
        id: 'pub-12',
        category: 'Accepted',
        year: 'Accepted for Publication April 2026',
        status: 'accepted',
        title: 'Genetic Characterization of Freshwater Fishes using DNA Barcoding with 12S rRNA Gene from rivers of Malakand Division, Pakistan',
        journal: 'Journal of Freshwater Ecology',
        doi: '',
        citation: 'Genetic Characterization of Freshwater Fishes using DNA Barcoding with 12S rRNA Gene from rivers of Malakand Division, Pakistan. Journal of Freshwater Ecology (Accepted for Publication April 2026).',
      },

      {
        id: 'pub-thyroid-2026',
        category: 'Under Review',
        year: 'Submitted 28/11/2026',
        sortOrder: 20261128,
        status: 'under-review',
        title: 'Laboratory correlates of thyroid dysfunction survive sex stratification and age adjustment: a cross-sectional study',
        journal: 'Annals of Medicine',
        doi: '',
        citation: 'Laboratory correlates of thyroid dysfunction survive sex stratification and age adjustment: a cross-sectional study. Annals of Medicine (Submitted 28/11/2026).',
      },
      {
        id: 'pub-kunduz-2026',
        category: 'Under Review',
        year: 'Submitted 11/11/2026',
        sortOrder: 20261111,
        status: 'under-review',
        title: 'Groundwater Quality Assessment in Kunduz Province, Afghanistan: Insights from Multivariate Statistical Analysis and the Weighted Arithmetic Water Quality Index',
        journal: 'Journal of Natural Science Review',
        doi: '',
        citation: 'Groundwater Quality Assessment in Kunduz Province, Afghanistan: Insights from Multivariate Statistical Analysis and the Weighted Arithmetic Water Quality Index. Journal of Natural Science Review (Submitted 11/11/2026).',
      },
      {
        id: 'pub-14',
        category: 'Under Review',
        year: 'Submitted March 2026',
        status: 'under-review',
        title: 'Bridging or Widening? The Perceived Water Quality–Practice Gap in Water Safety and Hygiene Behaviors Among the Kabul University Community',
        journal: 'Frontiers in Public Health',
        doi: '',
        citation: 'Bridging or Widening? The Perceived Water Quality–Practice Gap in Water Safety and Hygiene Behaviors Among the Kabul University Community. Frontiers in Public Health (Submitted March 2026).',
      },
      {
        id: 'pub-15',
        category: 'Under Review',
        year: 'Submitted March 2026',
        status: 'under-review',
        title: 'Beyond Good Intentions: The Attitude – Knowledge – Practice Gap and Predictors of Safe Medical Waste Management in Afghan Hospitals',
        journal: 'PLOS Global Public Health',
        doi: '',
        citation: 'Beyond Good Intentions: The Attitude – Knowledge – Practice Gap and Predictors of Safe Medical Waste Management in Afghan Hospitals. PLOS Global Public Health (Submitted March 2026).',
      },
      {
        id: 'pub-16',
        category: 'Under Review',
        year: 'Submitted March 2026',
        status: 'under-review',
        title: 'Willing but Unable: Applying the Theory of Planned Behavior to Plastic Waste Reduction in Kabul, Afghanistan',
        journal: 'Sustainability: Science, Practice and Policy',
        doi: '',
        citation: 'Willing but Unable: Applying the Theory of Planned Behavior to Plastic Waste Reduction in Kabul, Afghanistan. Sustainability: Science, Practice and Policy (Submitted March 2026).',
      },
      {
        id: 'pub-17',
        category: 'Under Review',
        year: 'Submitted February 2026',
        status: 'under-review',
        title: 'Climate-Driven Phenological Shifts in Plants and Animals: A Review of Mechanisms, Impacts, and Research Frontiers',
        journal: 'All Life',
        doi: '',
        citation: 'Climate-Driven Phenological Shifts in Plants and Animals: A Review of Mechanisms, Impacts, and Research Frontiers. All Life (Submitted February 2026).',
      },

      {
        id: 'pub-18',
        category: 'Conference Paper',
        year: 'Kabul, Afghanistan | January 2026',
        status: 'conference',
        title: 'The Dual Role of Environment and Particle Characteristics in Shaping Nanoplastics Toxicity and Fate',
        journal: 'National Conference on Environmental Sustainability, Disaster, and Natural Resources Management',
        doi: '',
        citation: 'The Dual Role of Environment and Particle Characteristics in Shaping Nanoplastics Toxicity and Fate. National Conference on Environmental Sustainability, Disaster, and Natural Resources Management, Kabul, Afghanistan (January 2026).',
      },
      {
        id: 'pub-19',
        category: 'Conference Paper',
        year: 'Kuala Lumpur, Malaysia | August 2021',
        status: 'conference',
        title: 'Interactive Effect of Salinity and Zinc Oxide Nanoparticles on Javanese Medaka (Oryzias javanicus) Embryos',
        journal: 'The 12th International Fundamental Science Congress',
        doi: '',
        citation: 'Interactive Effect of Salinity and Zinc Oxide Nanoparticles on Javanese Medaka (Oryzias javanicus) Embryos. The 12th International Fundamental Science Congress, Kuala Lumpur, Malaysia (August 2021).',
      },
    ];

    let newsData = [
      {
        id: 'news-bmc-qargha-2026',
        category: { en: 'Publication', da: 'انتشار مقاله', ps: 'علمي خپرونه' },
        date: 'March 2026',
        author: 'Naweedullah Amin',
        readTime: 'BMC Agriculture',
        doi: 'https://doi.org/10.1186/s44399-026-00036-y',
        paperTitle: 'Comparative assessment of water quality and rainbow trout performance between inflow and culture pond sites at Qargha Fish Farm, Afghanistan',
        title: {
          en: 'New Research on Water Quality and Fish Performance Published in BMC Agriculture',
          da: 'نشر تحقیق جدید درباره کیفیت آب و رشد ماهی در ژورنال معتبر BMC Agriculture',
          ps: 'په BMC Agriculture ژورنال کې د اوبو کیفیت او د کبانو د ودې په اړه نوې څېړنه خپره شوه',
        },
        excerpt: {
          en: 'Results showed strong spatial and seasonal variations, with low spring DO levels and positive allometric growth of trout despite variable water quality.',
          da: 'نتایج این تحقیق نشان داد که کیفیت آب دارای تغییرات قوی مکانی و فصلی است؛ سطح اکسیجن منحل (DO) در فصل بهار پایین بود و ماهی قزل‌آلا با وجود نوسانات کیفیت آب، رشد آلومتریک مثبت نشان داد.',
          ps: 'پایلو وښوده چې د اوبو کیفیت پیاوړي مکاني او موسمي بدلونونه لري، په پسرلي کې د منحل اکسیجن کچه ټیټه وه خو سره له دې هم قزل‌آلا کبانو مثبته وده وښوده.',
        },
        intro: {
          en: 'Our research group has published a new peer-reviewed study in BMC Agriculture titled "Comparative assessment of water quality and rainbow trout performance between inflow and culture pond sites at Qargha Fish Farm, Afghanistan."',
          da: 'گروپ تحقیقاتی ما یک مقاله علمی و داوری‌شده جدید را در ژورنال معتبر BMC Agriculture با عنوان «ارزیابی مقایسوی کیفیت آب و عملکرد ماهی قزل‌آلای رنگین‌کمان میان بخش ورودی آب و حوض‌های پرورش در فارم ماهی قرغه، افغانستان» منتشر کرد.',
          ps: 'زموږ څېړنیزې ډلې په BMC Agriculture نړیوال ژورنال کې د قرغې د کبانو په فارم کې د اوبو کیفیت او د قزل‌آلا کبانو د ودې په اړه نوې علمي څېړنه خپره کړه.',
        },
        overview: {
          en: 'Conducted at Qargha Fish Farm in Kabul, this study evaluated spatial and seasonal variations in aquaculture water quality parameters alongside rainbow trout growth and biometric performance between inflow water and culture pond sites.',
          da: 'این مطالعه در فارم ماهی قرغه کابل اجرا شد و تغییرات مکانی و فصلی پارامترهای کیفیت آب پرورش ماهی را هم‌زمان با شاخص‌های رشد و بیومتریک ماهی قزل‌آلا میان آب ورودی و حوض‌های پرورش ارزیابی کرد.',
          ps: 'دا مطالعه د کابل په قرغه فارم کې ترسره شوه او د اوبو د ورننوتلو او د پرورش حوضونو ترمنځ یې د اوبو کیفیت او د کبانو د ودې شاخصونه وارزول.',
        },
        keyFindings: [
          'Spatial & Seasonal Variability: Strong spatial and seasonal variations were documented across inflow and culture pond sites.',
          'Dissolved Oxygen Dynamics: Low dissolved oxygen (DO) levels were recorded during spring, highlighting critical seasonal management needs.',
          'Fish Growth Performance: Rainbow trout exhibited positive allometric growth despite variable water quality conditions.',
          'Aquaculture Management: Provides practical baseline evidence for sustainable cold-water aquaculture management in Afghanistan.',
        ],
        methodology: [
          'Comparative field monitoring across inflow and culture pond sites at Qargha Fish Farm',
          'Multi-parameter physicochemical water quality evaluation across seasons',
          'Biometric fish performance and length-weight growth analysis',
        ],
        significance: [
          'Guides water quality and oxygen management in local fish farms',
          'Strengthens evidence-based aquaculture practices in Kabul',
          'Provides open peer-reviewed baseline data in BMC Agriculture',
        ],
        conclusion: {
          en: 'Read the full peer-reviewed article directly via the DOI link below.',
          da: 'متن کامل این مقاله علمی را می‌توانید مستقیماً از طریق لینک DOI زیر مطالعه کنید.',
          ps: 'د دې علمي مقالې بشپړ متن د لاندې DOI لینک له لارې لوستلی شئ.',
        },
      },
      {
        id: 'news-jnsr-groundwater-2026',
        category: { en: 'Publication', da: 'انتشار مقاله', ps: 'علمي خپرونه' },
        date: 'March 2026',
        author: 'Naweedullah Amin',
        readTime: 'Journal of Natural Science Review',
        doi: 'https://doi.org/10.62810/jnsr.v4i1.372',
        paperTitle: 'Hydrogeochemical Assessment of Arsenic and Physicochemical Contaminations in Groundwater Wells in Kabul, Afghanistan',
        title: {
          en: 'New Research on Assessment of Groundwater Wells in Kabul Published in Journal of Natural Science Review',
          da: 'نشر تحقیق جدید درباره ارزیابی چاه‌های آب زیرزمینی کابل در Journal of Natural Science Review',
          ps: 'په Journal of Natural Science Review کې د کابل د ځمکې لاندې اوبو د څاګانو نوې ارزونه خپره شوه',
        },
        excerpt: {
          en: 'The results revealed severe arsenic contamination and elevated mineralization in groundwater across Kabul, with most samples exceeding WHO drinking water limits, rendering the water largely unsafe for direct consumption.',
          da: 'نتایج این تحقیق آلودگی شدید آرسنیک و افزایش املاح معدنی در آب‌های زیرزمینی کابل را آشکار ساخت؛ بیشتر نمونه‌ها فراتر از حدود مجاز سازمان صحی جهان (WHO) بودند که آب را برای مصرف مستقیم غیرمصؤون می‌سازد.',
          ps: 'پایلو په کابل کې د ځمکې لاندې اوبو کې د ارسنیک جدي ککړتیا او لوړ منرالونه وښودل؛ ډېری نمونې د روغتیا نړیوال سازمان (WHO) له معیارونو لوړې وې چې اوبه یې مستقیم څښاک ته نامناسبې کړې دي.',
        },
        intro: {
          en: 'Our research group has published a new peer-reviewed groundwater assessment in the Journal of Natural Science Review titled "Hydrogeochemical Assessment of Arsenic and Physicochemical Contaminations in Groundwater Wells in Kabul, Afghanistan."',
          da: 'گروپ تحقیقاتی ما ارزیابی جدید و داوری‌شده آب‌های زیرزمینی را در ژورنال Journal of Natural Science Review با عنوان «ارزیابی هایدروجئوکیمیاوی آرسنیک و آلودگی‌های فزیکی-کیمیاوی در چاه‌های آب زیرزمینی کابل، افغانستان» منتشر کرد.',
          ps: 'زموږ څېړنیزې ډلې په Journal of Natural Science Review ژورنال کې د کابل په څاګانو کې د ارسنیک او فزیکي-کیمیاوي ککړتیاوو هایدروجئوکیمیاوي ارزونه خپره کړه.',
        },
        overview: {
          en: 'This study investigated arsenic concentrations and key physicochemical water quality indicators in groundwater wells across Kabul to evaluate drinking water safety and public health risks.',
          da: 'این مطالعه غلظت آرسنیک و شاخص‌های کلیدی فزیکی-کیمیاوی کیفیت آب را در چاه‌های آب زیرزمینی نقاط مختلف کابل بررسی کرد تا مصؤونیت آب آشامیدنی و خطرات صحت عامه را ارزیابی نماید.',
          ps: 'دې مطالعې د کابل په بېلابېلو سیمو کې د څښاک اوبو خوندیتوب او د عامې روغتیا خطرونو ارزولو لپاره د ارسنیک کچه او د اوبو کیفیت فزیکي-کیمیاوي شاخصونه وڅېړل.',
        },
        keyFindings: [
          'Arsenic Contamination: Revealed severe arsenic contamination in groundwater wells across Kabul.',
          'Elevated Mineralization: Documented high mineralization and physicochemical contamination levels.',
          'WHO Limit Exceedances: Most groundwater samples exceeded World Health Organization (WHO) drinking water guideline limits.',
          'Public Health Risk: Findings indicate that groundwater in many sampled areas is largely unsafe for direct consumption without treatment.',
        ],
        methodology: [
          'Hydrogeochemical assessment of groundwater well samples across Kabul',
          'Measurement of arsenic and key physicochemical water quality parameters',
          'Water Quality Index (WQI) and WHO drinking water guideline compliance evaluation',
        ],
        significance: [
          'Highlights urgent priorities for drinking water monitoring and treatment in Kabul',
          'Supports evidence-based public health and groundwater protection policies',
          'Establishes published baseline hydrogeochemical data for future urban water studies',
        ],
        conclusion: {
          en: 'Access the complete published study directly through the DOI link below.',
          da: 'برای مطالعه کامل این مقاله منتشرشده از لینک DOI زیر استفاده کنید.',
          ps: 'د بشپړې خپرې شوې مقالې د لوستلو لپاره لاندې DOI لینک خلاص کړئ.',
        },
      },
    ];

    let teamData = {
      lead: {
        id: 'naweed',
        tier: 1,
        name: 'Naweedullah Amin',
        initials: 'NA',
        photo: './my-photo.jpg',
        role: 'MSc in Ecology | Assistant Professor',
        shortRole: 'Principal Investigator — Assistant Professor',
        department: 'Department of Zoology, Faculty of Biology, Kabul University, Afghanistan',
        interests: 'Fish Early-Life Biology and Development | Aquatic Ecology and Fisheries Sustainability | Environmental Drivers of Fish Survival and Recruitment | Freshwater Ecosystem Health | Climate and Environmental Stressors in Aquatic Systems | Aquatic Ecotoxicology and Environmental Risk Assessment',
        expertise: 'Aquatic Ecotoxicology: Fish embryo toxicity, nanoparticle toxicity, and chemical stress responses\nEnvironmental Toxicology: Emerging contaminants, heavy metals, and ecological risk assessment\nAquatic Ecology: Freshwater ecosystems, fish biology, and aquatic biodiversity\nEnvironmental Pollution: Microplastics, water quality, and environmental contamination\nEnvironmental Health: Water safety, KAP studies, and environmental health research\nResearch Methods: Experimental toxicology, statistical modelling, and quantitative research',
        email: 'sodes.amin123@gmail.com',
        orcid: 'https://orcid.org/0000-0001-7887-4902',
        linkedin: 'https://linkedin.com/in/naweedullah-amin',
        scholar: 'https://scholar.google.com/citations?hl=en&user=BnBhH2oAAAAJ&view_op=list_works&sortby=pubdate',
        biography: [
          'Naweedullah Amin is a faculty member in the Department of Zoology, Faculty of Biology, Kabul University. He has over six years of academic and research experience in aquatic ecotoxicology, water quality assessment, and environmental pollution studies. His work focuses on the impacts of chemical pollutants and nanoparticles on aquatic organisms, with an emphasis on fish physiology, ecosystem health, and environmental risk assessment.',
          'Mr. Amin holds a Master\'s degree in Ecology from Universiti Putra Malaysia, where he graduated with a perfect GPA (4.00) under the competitive World Bank HEDP Scholarship. He earned his Bachelor\'s degree in Biology with distinction from Kabul University. His research findings have been published in several reputable international journals, and he has presented at recognized conferences, including the International Fundamental Science Congress in Malaysia.',
          'He currently serves as Head of the Zoology Department, while also contributing as a member of the Faculty Academic Council, University Research Council, and University Promotions Committee. His additional roles include leading the Faculty Research Committee and supervising undergraduate research projects.',
          'Mr. Amin is also an active peer reviewer for international journals, including Ecotoxicology and Environmental Safety. His technical expertise includes biostatistical analysis (Python, SPSS), advanced laboratory techniques (XRD, DLS, TEM, ICP-MS), and interdisciplinary environmental research methodologies.',
          'He is recognized for his contributions to advancing environmental science research in Afghanistan and for supporting the development of young researchers through academic mentorship and capacity-building activities.',
        ],
        skillsList: [
          'Aquatic Ecotoxicology',
          'Water Quality Assessment',
          'Nanoparticle Toxicology',
          'Environmental Risk Assessment',
          'Fish Physiology & Ecosystem Health',
          'Biostatistical Analysis (Python, SPSS)',
          'Advanced Laboratory Techniques',
          'XRD, DLS, TEM, ICP-MS Analysis',
        ],
        positions: [
          'Head of Zoology Department — Faculty of Biology, Kabul University',
          'Principal Investigator — Eco-Health Nexus / BioHealth Hub Research Group',
          'Faculty Research Committee Lead',
        ],
        committees: [
          'Faculty Academic Council',
          'University Research Council',
          'University Promotions Committee',
          'Faculty Research Committee (Chair)',
        ],
        education: [
          'M.Sc. Ecology — Universiti Putra Malaysia (GPA: 4.00/4.00, World Bank HEDP Scholarship)',
          'B.Sc. Biology — Kabul University (Graduated with Distinction)',
        ],
      },
      assistants: [
        {
          id: 'taha',
          tier: 2,
          name: 'Sayeed Taha Rasooli',
          initials: 'TR',
          photo: './taha.jpg',
          role: 'Research Assistant',
          information: {
            en: 'B.Sc. Graduate, Faculty of Biology, Kabul University (2026) • Water Quality Laboratory Intern at NEPA (National Environmental Protection Agency)',
            da: 'فارغ‌التحصیل پوهنځی بیولوژی، پوهنتون کابل (سال ۲۰۲۶) • کارآموز در لابراتوار کیفیت آب اداره ملی حفاظت محیط زیست (NEPA)',
            ps: 'د کابل پوهنتون د بیولوژۍ پوهنځي فارغ (۲۰۲۶) • د چاپیریال ساتنې ملي ادارې (NEPA) د اوبو کیفیت لابراتوار کې کارآموز',
          },
          interests: 'Drinking water quality and WASH, groundwater and surface water pollution, spatial mapping and biostatistics of water resources, alongside broader environmental monitoring and air quality.',
          skills: [
            'Water Quality Assessment',
            'WQI Calculation',
            'Statistical Data Analysis (R, SPSS & Python)',
            'Spatial Mapping (GIS & Remote Sensing)',
            'WASH & Environmental Research',
          ],
          project: 'Bridging or Widening? The Perceived Water Quality–Practice Gap in Water Safety and Hygiene Behaviors Among the Kabul University Community',
          email: 'Shariar.rasooli@gmail.com',
          orcid: 'https://orcid.org/0009-0001-4919-6468',
          linkedin: 'https://www.linkedin.com/in/sayeed-taha-rasooli-277348448?utm_source=share_via&utm_content=profile&utm_medium=member_android',
        },
        {
          id: 'najeeb',
          tier: 2,
          name: 'Najibullah Sarwari',
          initials: 'NU',
          photo: './najeeb.jpg',
          role: 'Research Assistant',
          information: {
            en: 'B.Sc. Graduate, Faculty of Biology, Kabul University (2026) • Water Quality Laboratory Intern at NEPA (National Environmental Protection Agency)',
            da: 'فارغ‌التحصیل پوهنځی بیولوژی، پوهنتون کابل (سال ۲۰۲۶) • کارآموز در لابراتوار کیفیت آب اداره ملی حفاظت محیط زیست (NEPA)',
            ps: 'د کابل پوهنتون د بیولوژۍ پوهنځي فارغ (۲۰۲۶) • د چاپیریال ساتنې ملي ادارې (NEPA) د اوبو کیفیت لابراتوار کې کارآموز',
          },
          interests: 'Ecosystem Ecology, Climate Change Impacts, and Ecological Conservation, with a focus on ecosystem resilience, restoration, and sustainable management.',
          skills: [
            'IBM SPSS Statistics',
            'QGIS',
            'R Programming',
            'Python',
            'Water Quality Assessment',
            'Ecological Data Analysis',
          ],
          project: 'Investigating the role of honeybee in pollination and their economic importance in Afghanistan',
          email: 'najibullahsarwari13@gmail.com',
          orcid: 'https://orcid.org/0009-0005-9059-1901',
          linkedin: 'https://www.linkedin.com/in/najibullah-sarwari-b4472835a?utm_source=share_via&utm_content=profile&utm_medium=member_android',
        },
      ],
      students: [
        {
          id: 'farhad',
          tier: 3,
          name: 'Farhad Alizada',
          initials: 'FA',
          photo: './farhad.jpg',
          role: 'Undergraduate Student',
          project: 'Biodiversity Awareness and Conservation',
          focus: 'Knowledge, attitudes, and practices regarding biodiversity conservation among Kabul University students.',
          email: 'mustafaahmadi00036@gmail.com',
        },
        {
          id: 'fazal',
          tier: 3,
          name: 'Fazal Rabi Mohammadi',
          initials: 'FM',
          photo: './fazal.jpg',
          role: 'Undergraduate Student',
          project: 'Water Conservation and Household Practices',
          focus: 'Household water conservation knowledge, attitudes, and practices among residents of Kabul City.',
          email: 'fazalrabimohammadi676@gmail.com',
        },
        {
          id: 'rohullah',
          tier: 3,
          name: 'Rohullah Norkhili',
          initials: 'RN',
          photo: './R.jpg',
          role: 'Undergraduate Student',
          project: 'Traditional Herbal Medicine and Public Health',
          focus: 'Knowledge, attitudes, and practices regarding the use of traditional herbal medicine among residents of Kabul City.',
          email: 'hazimruhullah@gmail.com',
        },
        {
          id: 'reza',
          tier: 3,
          name: 'Mohammad Riza Mohammadi',
          initials: 'MM',
          photo: './reza.jpg',
          role: 'Undergraduate Student',
          project: 'Sustainable Consumption Behaviour',
          focus: 'Knowledge, attitudes, and practices related to sustainable consumption among residents of Kabul City.',
          email: 'mohammadrizamohammadi99@gmail.com',
        },
        {
          id: 'omran',
          tier: 3,
          name: 'Omran Omari',
          initials: 'OO',
          photo: './omran.jpg',
          role: 'Undergraduate Student',
          project: 'Plastic Pollution Awareness and Behaviour',
          focus: 'Knowledge, attitudes, and practices concerning plastic pollution among residents of Kabul City.',
          email: 'imrankhanzazai588@gmail.com',
        },
        {
          id: 'ezatullah',
          tier: 3,
          name: 'Ezatullah Habibi',
          initials: 'EH',
          photo: './E.jpg',
          role: 'Undergraduate Student',
          project: 'Student Perceptions and Behaviour Regarding Plastic Pollution',
          focus: 'An assessment of the beliefs and behaviours of Kabul University students regarding plastic pollution.',
          email: '',
        },
        {
          id: 'sulaiman',
          tier: 3,
          name: 'Sulaiman Shirzad',
          initials: 'SS',
          photo: './S.jpg',
          role: 'Undergraduate Student',
          project: 'Fish Consumption Behaviour',
          focus: 'Applying the Theory of Planned Behavior to investigate fish consumption intentions and behaviours among residents of Kabul City.',
          email: 'sulaimanmaher24@gmail.com',
        },
        {
          id: 'farzad',
          tier: 3,
          name: 'Farzad Noori',
          initials: 'FN',
          photo: './Farzad.jpg',
          role: 'Undergraduate Student',
          project: 'Drinking Water Safety and Public Health',
          focus: 'An assessment of knowledge, health-related practices, and potential sources of drinking water contamination among residents of Kabul City.',
          email: '',
        },
      ],

      graduates: [
        {
          id: 'ali',
          tier: 4,
          name: 'Ali Alizada',
          initials: 'AL',
          photo: './ali.jpg',
          role: 'B.Sc. Biology Graduate',
          gradYear: '2026',
          project: 'Assessment of Knowledge, Attitudes and Practices of Kabul Citizens Regarding Air Pollution',
          focus: 'Air pollution, Public health behavior, Survey methodology',
          email: '',
          orcid: '',
          linkedin: '',
        },
        {
          id: 'bashir',
          tier: 4,
          name: 'Sayeed Bashir',
          initials: 'SB',
          photo: './male.png',
          role: 'B.Sc. Biology Graduate',
          gradYear: '2026',
          project: 'Investigating the Role of Knowledge and Behavior of Healthcare Workers in Reducing Biological Contamination from Medical Waste in Kabul Health Centers',
          focus: 'Medical waste, Public health behavior, Survey methodology',
          email: '',
          orcid: '',
          linkedin: '',
        },
        {
          id: 'aziz',
          tier: 4,
          name: 'Azizullah Arfan',
          initials: 'AA',
          photo: './aziz.jpg',
          role: 'B.Sc. Biology Graduate',
          gradYear: '2026',
          project: 'Assessment of Attitudes and Behaviors of Kabul University Students Regarding Plastic Pollution Management and Its Role in Public Health and Environmental Protection',
          focus: 'Plastic pollution, Public health behavior, Survey methodology',
          email: '',
          orcid: '',
          linkedin: '',
        },
      ],
    };

    let researchData = [

      {
        id: 'res-5',
        status: 'active',
        icon: 'fa-fish',
        title: 'The First Empirical Assessment of Fish Consumption Behavior in Afghanistan: A TPB-Based Survey in Kabul',
        focusArea: 'Food Safety & Nutrition',
        metaType: 'location',
        metaValue: 'Kabul City',
        methodology: 'Survey research on consumption patterns, safety awareness, and risk perceptions related to fish as a food source.',
      },

      {
        id: 'res-1',
        status: 'completed',
        icon: 'fa-tint',
        title: 'Bridging or Widening? The Perceived Water Quality–Practice Gap in Water Safety and Hygiene Behaviors Among the Kabul University Community',
        focusArea: 'Public Health & Water Safety',
        metaType: 'location',
        metaValue: 'Kabul University Campus',
        methodology: 'Survey-based assessment of knowledge, attitudes, and practices (KAP) regarding drinking water safety among university population.',
      },
      {
        id: 'res-2',
        status: 'completed',
        icon: 'fa-hospital',
        title: 'Healthcare Workers’ Knowledge and Practices as Determinants of Biological Contamination Control in Medical Waste: Evidence from Kabul',
        focusArea: 'Medical Waste Management & Public Health',
        metaType: 'location',
        metaValue: 'Kabul Health Centers',
        methodology: 'Evaluation of healthcare worker practices, knowledge assessment, and biological contamination monitoring in medical facilities.',
      },
      {
        id: 'res-3',
        status: 'completed',
        icon: 'fa-recycle',
        title: 'Plastic Pollution Management in Kabul: University Students’ Attitudes, Behaviors, and Implications for Health and the Environment',
        focusArea: 'Plastic Pollution & Behavioral Science',
        metaType: 'location',
        metaValue: 'Kabul University',
        methodology: 'Theory of Planned Behavior applied through structured surveys and behavioral analysis among the student population.',
      },
      {
        id: 'res-4',
        status: 'completed',
        icon: 'fa-wind',
        title: 'Understanding Public Awareness and Behavioral Responses to Air Pollution in Kabul: A KAP Assessment',
        focusArea: 'Air Quality & Public Awareness',
        metaType: 'location',
        metaValue: 'Kabul City',
        methodology: 'Community-based survey assessing awareness, perceptions, and protective behaviors related to air pollution.',
      },
      {
        id: 'res-8',
        status: 'completed',
        icon: 'fa-leaf',
        title: 'Willing but Unable: Applying the Theory of Planned Behavior to Plastic Waste Reduction in Kabul, Afghanistan',
        focusArea: 'Behavioral & Environmental Psychology',
        metaType: 'duration',
        metaValue: 'June 2025 – July 2025',
        methodology: 'Theory of Planned Behavior applied through structured surveys to identify psychological factors, contextual barriers, and intervention strategies for plastic waste reduction in urban Afghanistan.',
      },
      {
        id: 'res-7',
        status: 'completed',
        icon: 'fa-water',
        title: 'Water Quality & Fish Health Assessment - Qargha Fish Farm, Kabul',
        focusArea: 'Aquaculture & Environmental Monitoring',
        metaType: 'duration',
        metaValue: 'October 2023 – November 2024',
        methodology: 'Evaluation of 16 water quality parameters; fish health assessment via biometric indices (K-factor, HSI, GSI).',
      },
      {
        id: 'res-6',
        status: 'completed',
        icon: 'fa-microscope',
        title: 'Nanoparticle Ecotoxicology Study - Javanese Medaka Model',
        focusArea: 'Aquatic Ecotoxicology',
        metaType: 'duration',
        metaValue: 'December 2019 – February 2021',
        methodology: 'Developmental toxicity assessment of ZnO nanoparticles using Javanese Medaka; nanoparticle characterization (XRD, TEM, DLS, ICP-MS).',
      },
    ];

    let galleryData = [
      {
        id: 'gal-sample-1',
        category: 'lab',
        image: './gallery-lab-1.jpg',
        icon: 'fa-microscope',
        location: {
          en: 'Zoology & Water Quality Lab, Kabul University',
          da: 'لابراتوار زولوژی و کیفیت آب، پوهنتون کابل',
          ps: 'د زولوژۍ او اوبو کیفیت لابراتوار، کابل پوهنتون',
        },
        title: {
          en: 'Water Quality & Physicochemical Analysis (Sample)',
          da: 'آزمایش کیفیت آب و پارامترهای فزیکی-کیمیاوی (نمونه)',
          ps: 'د اوبو کیفیت او فزیکي-کیمیاوي تحلیل (بېلګه)',
        },
        desc: {
          en: 'Sample gallery entry. Upload your real photos from admin.html and they will appear here automatically.',
          da: 'این یک نمونه است؛ به‌محض آپلود عکس‌های جدید از طریق پنل مدیریت (admin.html)، تصاویر شما به‌صورت خودکار اینجا نمایش داده می‌شوند.',
          ps: 'دا یوه بېلګه ده؛ کله چې د admin.html له لارې نوي انځورونه پورته کړئ، په اتومات ډول دلته ښکاري.',
        },
        date: '2026',
      },
    ];

    let learnData = [
      {
        id: 'learn-sample-1',
        tag: { en: 'Water Quality', da: 'کیفیت آب', ps: 'د اوبو کیفیت' },
        image: './learn-1.jpg',
        fallbackImg: 'https://picsum.photos/id/15/1200/700',
        fallbackGrad: 'linear-gradient(135deg, #155e75, #14532d)',
        title: {
          en: 'Understanding the Water Quality Index (WQI) in Groundwater Studies',
          da: 'آشنایی با شاخص کیفیت آب (WQI) در مطالعات آب‌های زیرزمینی',
          ps: 'د ځمکې لاندې اوبو مطالعاتو کې د اوبو کیفیت شاخص (WQI) پېژندنه',
        },
        content: {
          en: 'The Water Quality Index (WQI) is a powerful composite mathematical tool that converts multiple physical, chemical, and biological water parameters—such as pH, electrical conductivity (EC), total dissolved solids (TDS), hardness, nitrate, and trace metals—into a single clear score representing overall drinking water suitability.\n\nThis is a sample article. As soon as you publish your own articles and photos via admin.html, they will automatically appear here and rotate inside the 3 Home diamonds.',
          da: 'شاخص کیفیت آب (WQI) یک ابزار علمی و ریاضیکی دقیق است که چندین پارامتر فزیکی، کیمیاوی و بیولوژیکی آب—مانند pH، هدایت برقی (EC)، مجموع جامدات منحل (TDS)، سختی آب، نایتریت و فلزات سنگین—را به یک عدد واحد و قابل فهم تبدیل می‌کند تا میزان مناسب بودن آب برای آشامیدن به وضوح مشخص شود.\n\nاین یک مطلب نمونه است؛ به محض نشر مطالب و عکس‌های جدید از طریق پنل مدیریت (admin.html)، مقالات شما به‌صورت خودکار در اینجا و در سه مربع چرخان صفحه اصلی نمایش داده می‌شوند.',
          ps: 'د اوبو کیفیت شاخص (WQI) یوه علمي او ریاضیکي طریقه ده چې د اوبو ګڼ فزیکي او کیمیاوي پارامترونه په یوه واحده نمره بدلوي ترڅو د څښاک لپاره د اوبو مناسبوالی روښانه شي.\n\nدا یوه بېلګه ده؛ د admin.html له لارې ستاسو نوې لیکنې او انځورونه به په اتومات ډول دلته او د کور پاڼې په درې مربع‌ګانو کې ښکاره شي.',
        },
        date: 'November 2026',
        author: 'Sayeed Taha Rasooli',
      },
    ];

    let certificatesData = [];

    */

    function renderIconOnlyContacts(person, showFullSet = false) {
      const items = [];

      if (person.email) {
        items.push(`
          <a
            href="mailto:${person.email}"
            title="${person.email}"
            aria-label="Email ${person.name}"
            class="w-10 h-10 rounded-full inline-flex items-center justify-center bg-sapphire-600/15 text-sapphire-700 dark:text-sapphire-400 border border-sapphire-500/30 hover:bg-sapphire-600 hover:text-white transition-all duration-200 hover:scale-110"
          ><i class="fas fa-envelope text-sm"></i></a>
        `);
      } else if (showFullSet) {
        items.push(`
          <button
            type="button"
            onclick="showToast(UI_TEXT[currentLang].common.noEmailToast)"
            title="Email"
            aria-label="Email"
            class="w-10 h-10 rounded-full inline-flex items-center justify-center bg-sapphire-600/10 text-sapphire-700/70 dark:text-sapphire-400/75 border border-sapphire-500/25 hover:bg-sapphire-600 hover:text-white transition-all duration-200 hover:scale-110"
          ><i class="fas fa-envelope text-sm"></i></button>
        `);
      }

      if (person.orcid) {
        items.push(`
          <a
            href="${person.orcid}"
            target="_blank"
            rel="noopener noreferrer"
            title="ORCID"
            aria-label="ORCID"
            class="w-10 h-10 rounded-full inline-flex items-center justify-center bg-gold-500/15 text-gold-600 dark:text-gold-400 border border-gold-500/35 hover:bg-gold-500 hover:text-slate-950 transition-all duration-200 hover:scale-110"
          ><i class="fab fa-orcid text-base"></i></a>
        `);
      } else if (showFullSet) {
        items.push(`
          <button
            type="button"
            onclick="showToast(UI_TEXT[currentLang].common.noLinkToast)"
            title="ORCID"
            aria-label="ORCID"
            class="w-10 h-10 rounded-full inline-flex items-center justify-center bg-gold-500/10 text-gold-600/75 dark:text-gold-400/75 border border-gold-500/30 hover:bg-gold-500 hover:text-slate-950 transition-all duration-200 hover:scale-110"
          ><i class="fab fa-orcid text-base"></i></button>
        `);
      }

      if (person.linkedin) {
        items.push(`
          <a
            href="${person.linkedin}"
            target="_blank"
            rel="noopener noreferrer"
            title="LinkedIn"
            aria-label="LinkedIn"
            class="w-10 h-10 rounded-full inline-flex items-center justify-center bg-sapphire-600/15 text-sapphire-700 dark:text-sapphire-400 border border-sapphire-500/30 hover:bg-sapphire-600 hover:text-white transition-all duration-200 hover:scale-110"
          ><i class="fab fa-linkedin-in text-sm"></i></a>
        `);
      } else if (showFullSet) {
        items.push(`
          <button
            type="button"
            onclick="showToast(UI_TEXT[currentLang].common.noLinkToast)"
            title="LinkedIn"
            aria-label="LinkedIn"
            class="w-10 h-10 rounded-full inline-flex items-center justify-center bg-sapphire-600/10 text-sapphire-700/70 dark:text-sapphire-400/75 border border-sapphire-500/25 hover:bg-sapphire-600 hover:text-white transition-all duration-200 hover:scale-110"
          ><i class="fab fa-linkedin-in text-sm"></i></button>
        `);
      }

      if (person.scholar) {
        items.push(`
          <a
            href="${person.scholar}"
            target="_blank"
            rel="noopener noreferrer"
            title="Google Scholar"
            aria-label="Google Scholar"
            class="w-10 h-10 rounded-full inline-flex items-center justify-center bg-gold-500/15 text-gold-600 dark:text-gold-400 border border-gold-500/35 hover:bg-gold-500 hover:text-slate-950 transition-all duration-200 hover:scale-110"
          ><i class="fas fa-graduation-cap text-sm"></i></a>
        `);
      }
      if (!items.length) return '';
      return `<div class="flex items-center justify-center gap-3">${items.join('')}</div>`;
    }

    let currentLang = 'en';
    let currentTab = 'home';
    let currentResearchFilter = 'all';
    let currentPubFilter = 'All';
    let currentGalleryFilter = 'all';
    let newsIdx = 0;
    let newsTimer = null;
    let newsPaused = false;
    let diamondIdx = 0;
    let diamondTimer = null;

    const CORE_TABS = ['home', 'about', 'research', 'publications', 'team', 'news', 'gallery', 'certificates', 'opportunities'];

    const TAB_PAGES = {
      home: 'index.html',
      about: 'about.html',
      research: 'research.html',
      publications: 'publications.html',
      team: 'team.html',
      news: 'news.html',
      gallery: 'gallery.html',
      certificates: 'certificates.html',
      opportunities: 'opportunities.html',
      guide: 'learn.html',
    };


    function setLanguage(lang) {
      currentLang = lang;
      try { localStorage.setItem('bhh_lang', lang); } catch (_) {}
      const isRTL = lang === 'da' || lang === 'ps';
      document.documentElement.lang = lang;
      document.documentElement.dir = isRTL ? 'rtl' : 'ltr';

      document.querySelectorAll('.lang-btn').forEach((btn) => {
        const active = btn.dataset.lang === lang;
        btn.className = active
          ? 'lang-btn px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-gradient-to-r from-gold-500 to-gold-400 text-slate-950 shadow-sm transition-all duration-200'
          : 'lang-btn px-2.5 py-1 rounded-full text-[11px] font-extrabold text-slate-800 dark:text-slate-100 hover:text-sapphire-700 dark:hover:text-gold-400 transition-all duration-200';
      });

      const drawer = document.getElementById('mobile-drawer');
      const mobOverlay = document.getElementById('mobile-drawer-overlay');
      if (drawer && mobOverlay && mobOverlay.classList.contains('hidden')) {
        drawer.style.transform = isRTL ? 'translateX(-100%)' : 'translateX(100%)';
      }

      renderAll();
      ensureDynamicTranslationsForLang(lang);
    }

    function toggleTheme() {
      document.documentElement.classList.add('theme-transitioning');
      const isDark = document.documentElement.classList.toggle('dark');
      try { localStorage.setItem('bhh_theme', isDark ? 'dark' : 'light'); } catch (_) {}
      clearTimeout(window.__bhhThemeTimer);
      window.__bhhThemeTimer = setTimeout(() => {
        document.documentElement.classList.remove('theme-transitioning');
      }, 760);
      showToast(isDark ? UI_TEXT[currentLang].common.darkToast : UI_TEXT[currentLang].common.lightToast);
    }

    function switchTab(tabId, highlightMemberId) {
      const targetPage = TAB_PAGES[tabId] || 'index.html';
      if (tabId !== currentTab) {
        const url = highlightMemberId
          ? `${targetPage}?member=${encodeURIComponent(highlightMemberId)}`
          : targetPage;
        window.location.href = url;
        return;
      }

      if (highlightMemberId) {
        setTimeout(() => {
          const el = document.getElementById(`member-card-${highlightMemberId}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.add('ring-2', 'ring-gold-400');
            setTimeout(() => el.classList.remove('ring-2', 'ring-gold-400'), 1800);
          }
        }, 120);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }

    function toggleMobileMenu(force) {
      const drawer = document.getElementById('mobile-drawer');
      const overlay = document.getElementById('mobile-drawer-overlay');
      const isHidden = overlay.classList.contains('hidden');
      const shouldOpen = typeof force === 'boolean' ? force : isHidden;
      const isRTL = document.documentElement.dir === 'rtl';

      if (shouldOpen) {
        overlay.classList.remove('hidden');
        drawer.classList.remove('is-closed');
        requestAnimationFrame(() => { drawer.style.transform = 'translateX(0)'; });
      } else {
        drawer.style.transform = isRTL ? 'translateX(-100%)' : 'translateX(100%)';
        setTimeout(() => {
          overlay.classList.add('hidden');
          drawer.classList.add('is-closed');
        }, 280);
      }
    }

    function renderNavigation() {
      const ui = UI_TEXT[currentLang];
      const nsEl = document.getElementById('nav-subtitle'); if (nsEl) nsEl.textContent = ui.navSubtitle;
      const mdsEl = document.getElementById('mobile-drawer-sub'); if (mdsEl) mdsEl.textContent = ui.navSubtitle;
      const mtl = document.getElementById('mobile-tabs-label');
      if (mtl) mtl.textContent = currentLang === 'da' ? 'تب‌ها' : (currentLang === 'ps' ? 'برخې' : 'Tabs');
      const thl = document.getElementById('theme-label');
      if (thl) {
        const isD = document.documentElement.classList.contains('dark');
        thl.textContent = currentLang === 'da'
          ? (isD ? 'حالت روز' : 'حالت شب')
          : (currentLang === 'ps' ? (isD ? 'ورځ' : 'شپه') : (isD ? 'Light' : 'Dark'));
      }

      const activeTabEmbers = `
        <span class="ember-emitter ember-emitter-tab" aria-hidden="true">
          <span class="ember-particle em-1"></span>
          <span class="ember-particle em-2"></span>
          <span class="ember-particle em-3"></span>
          <span class="ember-particle em-4"></span>
          <span class="ember-particle em-5"></span>
          <span class="ember-particle em-6"></span>
        </span>
      `;

      const coreHtml = CORE_TABS.map((id) => {
        const active = id === currentTab;
        return `
          <button onclick="switchTab('${id}')" class="px-2.5 2xl:px-3.5 py-2 rounded-full text-xs font-extrabold transition-all duration-200 whitespace-nowrap ${
            active
              ? 'nav-tab-active bg-sapphire-700 dark:bg-sapphire-600 text-white border border-gold-400 shadow-md'
              : 'text-slate-900 dark:text-slate-100 hover:text-sapphire-700 dark:hover:text-sapphire-400 hover:bg-white dark:hover:bg-white/10'
          }"><span>${ui.tabs[id]}</span>${active ? activeTabEmbers : ''}</button>
        `;
      }).join('');

      const guideActive = currentTab === 'guide';
      const guideHtml = `
        <span class="mx-1 h-4 w-px bg-slate-300 dark:bg-gold-500/40" aria-hidden="true"></span>
        <button onclick="switchTab('guide')" class="px-3.5 py-1.5 rounded-full text-xs font-extrabold transition-all duration-200 whitespace-nowrap inline-flex items-center gap-1.5 border ${
          guideActive
            ? 'nav-tab-active bg-gold-500 text-slate-950 border-sapphire-600 shadow-md'
            : 'border-dashed border-gold-600/70 dark:border-gold-400/70 text-gold-600 dark:text-gold-400 hover:bg-gold-500/15'
        }">
          <i class="fas fa-book-open text-[10px]"></i>
          <span>${ui.tabs.guide}</span>${guideActive ? activeTabEmbers : ''}
        </button>
      `;

      const dNavEl = document.getElementById('desktop-nav'); if (dNavEl) dNavEl.innerHTML = coreHtml + guideHtml;

      const mNavEl = document.getElementById('mobile-nav-list'); if (mNavEl) mNavEl.innerHTML = [...CORE_TABS, 'guide'].map((id) => {
        const active = id === currentTab;
        const isGuide = id === 'guide';
        return `
          ${isGuide ? '<div class="my-2 border-t border-dashed border-gold-500/40"></div>' : ''}
          <button onclick="switchTab('${id}'); toggleMobileMenu(false)" class="w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-extrabold transition ${
            active
              ? 'bg-sapphire-700 text-white border border-gold-400'
              : (isGuide
                  ? 'text-gold-600 dark:text-gold-400 border border-dashed border-gold-500/50 hover:bg-gold-500/10'
                  : 'text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10')
          }">
            <span>${ui.tabs[id]}</span>
            <i class="fas ${isGuide ? 'fa-book-open' : 'fa-chevron-right'} text-[10px] opacity-70"></i>
          </button>
        `;
      }).join('');

      const fNavEl = document.getElementById('footer-nav-grid'); if (fNavEl) fNavEl.innerHTML = [...CORE_TABS, 'guide'].map((id) => `
        <button onclick="switchTab('${id}')" class="text-start text-slate-300 hover:text-sapphire-400 transition text-xs font-semibold">${ui.tabs[id]}</button>
      `).join('');
    }

    function renderBanners() {
      const b = UI_TEXT[currentLang].banners;
      [
        ['about', b.about], ['research', b.research], ['pubs', b.publications],
        ['team', b.team], ['news', b.news], ['gallery', b.gallery],
        ['certs', b.certificates], ['opp', b.opportunities], ['guide', b.guide],
      ].forEach(([prefix, data]) => {
        const kEl = document.getElementById(`${prefix}-kicker`);
        const tEl = document.getElementById(`${prefix}-title`);
        const lEl = document.getElementById(`${prefix}-lead`);
        if (kEl) kEl.textContent = data.kicker;
        if (tEl) tEl.textContent = data.title;
        if (lEl) lEl.textContent = data.lead;
      });
    }

    
    function toggleHeroSplitCta(e) {
      const box = document.getElementById('hero-split-cta');
      if (!box) return;
      if (e && e.target && e.target.closest('.hero-split-opt')) return;
      const opening = !box.classList.contains('is-open');
      box.classList.toggle('is-open', opening);
      if (opening) {
        box.dataset.openedAt = String(Date.now());
      }
    }

    function handleHeroSplitAction(e, tabId) {
      if (e) e.stopPropagation();
      const box = document.getElementById('hero-split-cta');
      const isFineHover = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
      if (box && !isFineHover) {
        if (!box.classList.contains('is-open')) {
          box.classList.add('is-open');
          box.dataset.openedAt = String(Date.now());
          return;
        }
        const openedAt = parseInt(box.dataset.openedAt || '0', 10);
        if (Date.now() - openedAt < 280) {
          return;
        }
      }
      switchTab(tabId);
    }

    document.addEventListener('click', (e) => {
      const box = document.getElementById('hero-split-cta');
      if (box && !box.contains(e.target)) {
        box.classList.remove('is-open');
      }
    });

    function initHeroFrameLightOrbs() {
      const field = document.getElementById('hero-frame-light-fx');
      if (!field || field.dataset.ready === '1') return;
      field.dataset.ready = '1';
      const orbConfigs = [
        { l: 8,  t: 18, s: 10, d: 5.8, dl: 0.2, fx: 14,  fy: -16, cool: false },
        { l: 16, t: 74, s: 8,  d: 6.4, dl: 1.4, fx: 18,  fy: -20, cool: true  },
        { l: 24, t: 30, s: 6,  d: 5.2, dl: 2.6, fx: -12, fy: -14, cool: false },
        { l: 34, t: 84, s: 11, d: 7.0, dl: 0.8, fx: 12,  fy: -22, cool: false },
        { l: 44, t: 14, s: 7,  d: 5.6, dl: 3.1, fx: -14, fy: 16,  cool: true  },
        { l: 56, t: 86, s: 9,  d: 6.2, dl: 1.9, fx: -16, fy: -18, cool: false },
        { l: 66, t: 22, s: 11, d: 6.8, dl: 0.5, fx: 15,  fy: 14,  cool: false },
        { l: 76, t: 78, s: 7,  d: 5.4, dl: 2.4, fx: -14, fy: -20, cool: true  },
        { l: 86, t: 26, s: 9,  d: 6.0, dl: 1.1, fx: -18, fy: 14,  cool: false },
        { l: 91, t: 66, s: 12, d: 7.2, dl: 3.4, fx: -16, fy: -18, cool: false },
        { l: 12, t: 48, s: 7,  d: 5.9, dl: 2.0, fx: 16,  fy: -12, cool: true  },
        { l: 88, t: 46, s: 8,  d: 6.5, dl: 0.9, fx: -14, fy: -15, cool: false },
        { l: 30, t: 12, s: 6,  d: 5.5, dl: 4.0, fx: 10,  fy: 16,  cool: true  },
        { l: 70, t: 88, s: 8,  d: 6.1, dl: 2.8, fx: -12, fy: -16, cool: false },
      ];
      const html = orbConfigs.map((o) =>
        `<span class="light-orb${o.cool ? ' orb-cool' : ''}" style="left:${o.l}%;top:${o.t}%;width:${o.s}px;height:${o.s}px;animation-duration:${o.d}s;animation-delay:${o.dl}s;--fx:${o.fx}px;--fy:${o.fy}px;"></span>`
      ).join('');
      field.insertAdjacentHTML('beforeend', html);
    }

    function renderHome() {
      if (!document.getElementById('hero-headline')) return;
      const h = UI_TEXT[currentLang].home;
      document.getElementById('hero-headline').textContent = h.headline;
      document.getElementById('hero-subtitle').textContent = h.subtitle;
      const rBtn = document.getElementById('hero-cta-research');
      const jBtn = document.getElementById('hero-cta-join');
      if (rBtn) rBtn.innerHTML = `<span class="gold-shimmer-text">${h.ctaResearch}</span>`;
      if (jBtn) jBtn.innerHTML = `<span class="gold-shimmer-text">${h.ctaJoin}</span>`;
      document.getElementById('diamond-kicker').textContent = h.ovalTitle;
      document.getElementById('diamond-sub').textContent = h.ovalSub;
      updateDiamondBannerText(false);
      document.getElementById('home-news-label').textContent = h.newsLabel;
      const hnr = document.getElementById('home-news-read'); if (hnr) hnr.textContent = h.readArticle;
      document.getElementById('stats-heading').textContent = h.statsHeading;
      if (document.getElementById('featured-badge')) document.getElementById('featured-badge').textContent = h.featuredBadge;
      if (document.getElementById('featured-title')) document.getElementById('featured-title').textContent = h.featuredTitle;
      if (document.getElementById('featured-desc')) document.getElementById('featured-desc').textContent = h.featuredDesc;
      if (document.getElementById('featured-btn')) document.getElementById('featured-btn').textContent = h.featuredBtn;
      document.getElementById('values-heading').textContent = h.valuesHeading;
      document.getElementById('values-sub').textContent = h.valuesSub;

      document.getElementById('values-grid').innerHTML = h.values.map((v) => `
        <div class="lift-card rounded-3xl p-7 bg-white dark:bg-navy-850 border border-slate-200 dark:border-white/10 shadow-md text-center space-y-4">
          <div class="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-sapphire-700 to-sapphire-500 text-gold-300 flex items-center justify-center shadow-lg">
            <i class="fas ${v.icon} text-2xl"></i>
          </div>
          <h3 class="text-lg font-extrabold text-slate-900 dark:text-white">${v.title}</h3>
          <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">${v.desc}</p>
        </div>
      `).join('');

      updateHomeNewsBox(false);
      renderAutoPubStats(true);
    }

    function parseI18nField(raw) {
      if (raw == null || raw === '') return '';
      if (typeof raw === 'object') {
        return {
          en: String(raw.en || '').trim(),
          da: String(raw.da || '').trim(),
          ps: String(raw.ps || '').trim(),
        };
      }
      const s = String(raw);
      const trimmed = s.trim();
      if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        try {
          const obj = JSON.parse(trimmed);
          if (obj && typeof obj === 'object' && ('en' in obj || 'da' in obj || 'ps' in obj)) {
            return {
              en: String(obj.en || '').trim(),
              da: String(obj.da || '').trim(),
              ps: String(obj.ps || '').trim(),
            };
          }
        } catch (_) {}
      }
      return s;
    }


    // ---- Automatic Translation & Cache for Existing/Previous Posts (Gallery, News, Certificates, Learn) ----
    const BHH_TR_CACHE_KEY = 'bhh_auto_tr_cache_v1';
    const BHH_TR_CODE = { en: 'en', da: 'fa', ps: 'ps' };
    let bhhTrCache = {};
    try {
      bhhTrCache = JSON.parse(localStorage.getItem(BHH_TR_CACHE_KEY) || '{}') || {};
    } catch (_) { bhhTrCache = {}; }

    function saveBhhTrCache() {
      try {
        const keys = Object.keys(bhhTrCache);
        if (keys.length > 600) {
          keys.slice(0, keys.length - 500).forEach((k) => delete bhhTrCache[k]);
        }
        localStorage.setItem(BHH_TR_CACHE_KEY, JSON.stringify(bhhTrCache));
      } catch (_) {}
    }

    function polishAfghanDari(text) {
      return String(text || '')
        .replace(/دانشگاه‌های/g, 'پوهنتون‌های')
        .replace(/دانشگاه/g, 'پوهنتون')
        .replace(/دانشکده‌های/g, 'پوهنځی‌های')
        .replace(/دانشکده/g, 'پوهنځی')
        .replace(/دانشجویان/g, 'محصلین')
        .replace(/دانشجو/g, 'محصل')
        .replace(/آزمایشگاه‌های/g, 'لابراتوارهای')
        .replace(/آزمایشگاهی/g, 'لابراتواری')
        .replace(/آزمایشگاه/g, 'لابراتوار');
    }

    function detectSourceLangForText(str) {
      const s = String(str || '').trim();
      if (!s) return 'en';
      if (/[ټډړږګڼځڅېۍ]/.test(s)) return 'ps';
      if (/[؀-ۿ]/.test(s)) return 'da';
      return 'en';
    }

    function ensureI18nObj(val) {
      const parsed = parseI18nField(val);
      if (!parsed) return { en: '', da: '', ps: '' };
      if (typeof parsed === 'object') {
        return { en: parsed.en || '', da: parsed.da || '', ps: parsed.ps || '' };
      }
      const detected = detectSourceLangForText(parsed);
      return {
        en: detected === 'en' ? parsed : '',
        da: detected === 'da' ? parsed : '',
        ps: detected === 'ps' ? parsed : '',
      };
    }

    const BHH_TR_ERROR_RE = /MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID LANGUAGE|PLEASE SELECT TWO DISTINCT|TOO MANY REQUESTS|YOU USED ALL AVAILABLE/i;

    function splitForSafeTranslationUrl(text, maxEncodedLen = 1150) {
      const clean = String(text || '').trim();
      if (!clean) return [];
      if (encodeURIComponent(clean).length <= maxEncodedLen) return [clean];
      const sentences = clean.replace(/([.!?؟۔\u06D4])\s+/g, '$1\u0000').split('\u0000').filter(Boolean);
      const chunks = [];
      let cur = '';
      const pushWords = (seg) => {
        let buf = '';
        for (const w of seg.split(/\s+/).filter(Boolean)) {
          const c = buf ? `${buf} ${w}` : w;
          if (encodeURIComponent(c).length <= maxEncodedLen) buf = c;
          else {
            if (buf) chunks.push(buf);
            buf = encodeURIComponent(w).length <= maxEncodedLen ? w : w.slice(0, 180);
          }
        }
        if (buf) chunks.push(buf);
      };
      for (const s of sentences) {
        const cand = cur ? `${cur} ${s}` : s;
        if (encodeURIComponent(cand).length <= maxEncodedLen) cur = cand;
        else {
          if (cur) { chunks.push(cur); cur = ''; }
          if (encodeURIComponent(s).length <= maxEncodedLen) cur = s;
          else pushWords(s);
        }
      }
      if (cur) chunks.push(cur);
      return chunks;
    }

    async function fetchAutoTranslation(text, targetLang) {
      const clean = String(text || '').trim();
      if (!clean || BHH_TR_ERROR_RE.test(clean)) return '';
      const srcLang = detectSourceLangForText(clean);
      if (srcLang === targetLang) return clean;

      const cacheKey = `${targetLang}::${clean.slice(0, 120)}::${clean.length}`;
      if (bhhTrCache[cacheKey] && !BHH_TR_ERROR_RE.test(bhhTrCache[cacheKey])) return bhhTrCache[cacheKey];

      const fromCode = BHH_TR_CODE[srcLang] || 'auto';
      const toCode = BHH_TR_CODE[targetLang] || 'en';

      async function translateSeg(seg) {
        const pieces = splitForSafeTranslationUrl(seg, 1150);
        const out = [];
        for (const piece of pieces) {
          let trPiece = null;
          try {
            const gUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(fromCode)}&tl=${encodeURIComponent(toCode)}&dt=t&q=${encodeURIComponent(piece)}`;
            const r = await fetch(gUrl);
            if (r.ok) {
              const d = await r.json();
              if (Array.isArray(d) && Array.isArray(d[0])) {
                const joined = d[0].map((x) => (Array.isArray(x) && typeof x[0] === 'string' ? x[0] : '')).join('').trim();
                if (joined && !BHH_TR_ERROR_RE.test(joined)) trPiece = joined;
              }
            }
          } catch (_) {}
          if (trPiece === null) {
            try {
              const sub = splitForSafeTranslationUrl(piece, 420);
              const subOut = [];
              let ok = true;
              for (const sp of sub) {
                const mUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(sp)}&langpair=${encodeURIComponent(fromCode + '|' + toCode)}`;
                const r2 = await fetch(mUrl);
                if (r2.ok) {
                  const d2 = await r2.json();
                  const statusOk = !d2.responseStatus || Number(d2.responseStatus) === 200;
                  const t2 = d2 && d2.responseData && typeof d2.responseData.translatedText === 'string' ? d2.responseData.translatedText.trim() : '';
                  if (statusOk && t2 && !BHH_TR_ERROR_RE.test(t2)) { subOut.push(t2); continue; }
                }
                ok = false; break;
              }
              if (ok && subOut.length) trPiece = subOut.join(' ').trim();
            } catch (_) {}
          }
          if (trPiece === null) return null;
          out.push(trPiece);
        }
        const combined = out.join(' ').trim();
        return targetLang === 'da' ? polishAfghanDari(combined) : combined;
      }

      const paras = clean.split(/(\r?\n+)/);
      const outParas = [];
      for (const seg of paras) {
        if (!seg.trim()) outParas.push(seg);
        else {
          const r = await translateSeg(seg);
          if (r === null) return '';
          outParas.push(r);
        }
      }
      const finalTxt = outParas.join('');
      if (finalTxt && finalTxt !== clean && !BHH_TR_ERROR_RE.test(finalTxt)) {
        bhhTrCache[cacheKey] = finalTxt;
        saveBhhTrCache();
        return finalTxt;
      }
      return '';
    }

    let autoTranslateRunId = 0;
    async function ensureDynamicTranslationsForLang(lang) {
      const runId = ++autoTranslateRunId;
      const translateFieldIfMissing = async (obj, key) => {
        if (!obj || obj[key] == null || obj[key] === '') return false;
        const i18n = ensureI18nObj(obj[key]);
        if (i18n[lang]) {
          obj[key] = i18n;
          return false;
        }
        const sourceText = i18n.en || i18n.da || i18n.ps;
        if (!sourceText) return false;
        const tr = await fetchAutoTranslation(sourceText, lang);
        if (tr) {
          i18n[lang] = tr;
          obj[key] = i18n;
          return true;
        }
        return false;
      };

      const translateArrayIfMissing = async (obj, key) => {
        if (!obj || !Array.isArray(obj[key]) || !obj[key].length) return false;
        let changed = false;
        const updated = [];
        for (const entry of obj[key]) {
          const i18n = ensureI18nObj(entry);
          if (!i18n[lang]) {
            const src = i18n.en || i18n.da || i18n.ps;
            if (src) {
              const tr = await fetchAutoTranslation(src, lang);
              if (tr) { i18n[lang] = tr; changed = true; }
            }
          }
          updated.push(i18n);
        }
        obj[key] = updated;
        return changed;
      };

      const rerenderIfCurrent = () => {
        if (runId !== autoTranslateRunId || currentLang !== lang) return;
        updateHomeNewsBox(false);
        updateDiamondBannerText(false);
        renderNews();
        renderGallery();
        renderCertificates();
        renderGuidePlaceholder();
      };

      let anyChanged = false;

      if (currentTab === 'certificates') {
        for (const c of certificatesData.slice(0, certsVisibleCount)) {
          if (runId !== autoTranslateRunId) return;
          const c1 = await translateFieldIfMissing(c, 'title');
          const c2 = await translateFieldIfMissing(c, 'issuer');
          if (c1 || c2) anyChanged = true;
        }
        if (anyChanged) { rerenderIfCurrent(); anyChanged = false; }
      }

      if (currentTab === 'news' || currentTab === 'home') {
        const list = currentTab === 'home' ? newsData.slice(0, 5) : newsData.slice(0, newsVisibleCount);
        for (const n of list) {
          if (runId !== autoTranslateRunId) return;
          const fields = currentTab === 'home'
            ? ['category', 'title']
            : ['category', 'title', 'excerpt', 'intro', 'overview', 'conclusion'];
          for (const f of fields) {
            if (await translateFieldIfMissing(n, f)) anyChanged = true;
          }
          if (currentTab === 'news') {
            for (const af of ['keyFindings', 'methodology', 'significance']) {
              if (await translateArrayIfMissing(n, af)) anyChanged = true;
            }
          }
        }
        if (anyChanged) { rerenderIfCurrent(); anyChanged = false; }
      }

      if (currentTab === 'gallery') {
        for (const g of galleryData.slice(0, galleryVisibleCount)) {
          if (runId !== autoTranslateRunId) return;
          for (const f of ['location', 'title', 'desc']) {
            if (await translateFieldIfMissing(g, f)) anyChanged = true;
          }
        }
        if (anyChanged) { rerenderIfCurrent(); anyChanged = false; }
      }

      if (currentTab === 'guide' || currentTab === 'home') {
        const list = currentTab === 'home' ? learnData.slice(0, 6) : learnData.slice(0, learnVisibleCount);
        for (const l of list) {
          if (runId !== autoTranslateRunId) return;
          const fields = currentTab === 'home' ? ['tag', 'title'] : ['tag', 'title', 'content'];
          for (const f of fields) {
            if (await translateFieldIfMissing(l, f)) anyChanged = true;
          }
        }
        if (anyChanged) rerenderIfCurrent();
      }
    }

    function getLocalizedField(val) {
      const parsed = parseI18nField(val);
      if (!parsed) return '';
      if (typeof parsed === 'string') return parsed;
      const order = currentLang === 'da'
        ? ['da', 'en', 'ps']
        : (currentLang === 'ps' ? ['ps', 'da', 'en'] : ['en', 'da', 'ps']);
      for (const k of order) {
        if (parsed[k]) return parsed[k];
      }
      return '';
    }

    function getDiamondSlides() {
      if (!learnData.length) return [];
      return sortItemsByDateDesc(learnData, (it) => getLocalizedField(it.date)).map((item) => ({
        id: item.id,
        img: item.image || item.fallbackImg || '',
        fallbackImg: item.fallbackImg || 'https://picsum.photos/id/15/700/700',
        fallback: item.fallbackGrad || 'linear-gradient(135deg, #155e75, #14532d)',
        title: item.title,
      }));
    }

    function openCurrentLearnFromDiamond() {
      const slides = getDiamondSlides();
      const active = slides.length ? slides[diamondIdx % slides.length] : null;
      if (active) {
        window.location.href = `learn.html?article=${encodeURIComponent(active.id)}`;
      } else {
        window.location.href = 'learn.html';
      }
    }

    function setDiamondSlotImage(slotNum, slideObj, animate) {
      const layer = document.getElementById(`diamond-layer-${slotNum}`);
      const slotEl = document.getElementById(`diamond-slot-${slotNum}`);
      if (!layer || !slideObj) return;

      layer.style.background = slideObj.fallback;

      if (!animate) {
        layer.innerHTML = `<img src="${slideObj.img}" data-fallback="${slideObj.fallbackImg}" alt="" class="diamond-img visible" onerror="if(!this.dataset.fb && this.dataset.fallback){this.dataset.fb='1';this.src=this.dataset.fallback;}else{this.style.display='none';}" />`;
        return;
      }

      const incoming = document.createElement('img');
      incoming.src = slideObj.img;
      incoming.dataset.fallback = slideObj.fallbackImg || '';
      incoming.alt = '';
      incoming.className = 'diamond-img entering';
      incoming.onerror = function () {
        if (!this.dataset.fb && this.dataset.fallback) {
          this.dataset.fb = '1';
          this.src = this.dataset.fallback;
        } else {
          this.style.display = 'none';
        }
      };
      layer.appendChild(incoming);

      if (slotEl) {
        slotEl.classList.remove('shifting');
        void slotEl.offsetWidth;
        slotEl.classList.add('shifting');
      }

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          incoming.classList.remove('entering');
          incoming.classList.add('visible');
        });
      });

      setTimeout(() => {
        const imgs = layer.querySelectorAll('img');
        for (let i = 0; i < imgs.length - 1; i++) {
          imgs[i].remove();
        }
      }, 880);
    }

    function updateDiamondBannerText(animate) {
      const slides = getDiamondSlides();
      const n = slides.length;
      const titleEl0 = document.getElementById('diamond-topic-title');
      if (!n) {
        if (titleEl0 && dataLoadState.learn === 'loading') {
          titleEl0.textContent = getUiLoadingStrings().loading;
        }
        return;
      }
      const activeSlide = slides[diamondIdx % n];
      const titleEl = document.getElementById('diamond-topic-title');
      if (titleEl) {
        titleEl.textContent = getLocalizedField(activeSlide.title);
        if (animate) {
          titleEl.classList.remove('diamond-title-anim');
          void titleEl.offsetWidth;
          titleEl.classList.add('diamond-title-anim');
        }
      }
      const dotsEl = document.getElementById('diamond-dots');
      if (dotsEl) {
        dotsEl.innerHTML = slides.map((_, i) => `
          <span class="h-1.5 rounded-full transition-all duration-300 ${
            i === (diamondIdx % n)
              ? 'w-6 bg-gradient-to-r from-gold-400 to-sapphire-400'
              : 'w-1.5 bg-white/35'
          }"></span>
        `).join('');
      }
    }

    function initDiamondSlots() {
      const slides = getDiamondSlides();
      const n = slides.length;
      if (!n) return;
      const at = (offset) => slides[((diamondIdx + offset) % n + n) % n];
      setDiamondSlotImage(1, at(0), false);
      setDiamondSlotImage(2, at(-1), false);
      setDiamondSlotImage(3, at(-2), false);
      updateDiamondBannerText(false);
    }

    function advanceDiamondCascade() {
      const slides = getDiamondSlides();
      const n = slides.length;
      if (n < 2) return;
      diamondIdx = (diamondIdx + 1) % n;
      const at = (offset) => slides[((diamondIdx + offset) % n + n) % n];
      const s1 = at(0);
      const s2 = at(-1);
      const s3 = at(-2);

      setDiamondSlotImage(3, s3, true);
      setTimeout(() => setDiamondSlotImage(2, s2, true), 150);
      setTimeout(() => {
        setDiamondSlotImage(1, s1, true);
        updateDiamondBannerText(true);
      }, 300);
    }

    function startDiamondCascade() {
      clearInterval(diamondTimer);
      diamondTimer = setInterval(() => {
        if (currentTab === 'home') advanceDiamondCascade();
      }, 3600);
    }

    function updateHomeNewsBox(animate = true) {
      const titleEl = document.getElementById('home-news-title');
      if (!titleEl) return;
      if (!newsData.length) {
        titleEl.textContent = dataLoadState.news === 'loading' ? getUiLoadingStrings().loading : '';
        return;
      }
      const item = newsData[newsIdx % newsData.length];
      const slideEl = document.getElementById('home-news-slide');
      if (animate && slideEl) {
        slideEl.classList.remove('news-slide-anim');
        void slideEl.offsetWidth;
        slideEl.classList.add('news-slide-anim');
      }
      const tagEl = document.getElementById('home-news-tag');
      const dateEl = document.getElementById('home-news-date');
      const excerptEl = document.getElementById('home-news-excerpt');
      if (tagEl) tagEl.textContent = getLocalizedField(item.category);
      if (dateEl) dateEl.textContent = getLocalizedField(item.date);
      titleEl.textContent = getLocalizedField(item.title);
      if (excerptEl) excerptEl.textContent = getLocalizedField(item.excerpt);

      const dotsEl = document.getElementById('home-news-dots');
      if (dotsEl) {
        dotsEl.innerHTML = newsData.map((_, i) => `
          <button onclick="event.stopPropagation(); jumpNewsSlider(${i})" class="h-1.5 rounded-full transition-all duration-300 ${
            i === newsIdx
              ? 'w-7 bg-gradient-to-r from-sapphire-600 to-gold-400'
              : 'w-2 bg-white/40 hover:bg-white/75'
          }" aria-label="News item ${i + 1}"></button>
        `).join('');
      }
    }

    function stepNewsSlider(delta) {
      if (!newsData.length) return;
      newsIdx = (newsIdx + delta + newsData.length) % newsData.length;
      updateHomeNewsBox(true);
    }

    function jumpNewsSlider(idx) {
      newsIdx = idx;
      updateHomeNewsBox(true);
    }

    function openCurrentHomeNews() {
      const item = newsData[newsIdx % newsData.length];
      if (item) openNewsModal(item.id);
    }

    function startNewsSlider() {
      clearInterval(newsTimer);
      newsTimer = setInterval(() => {
        if (!newsPaused && currentTab === 'home' && newsData.length > 1) stepNewsSlider(1);
      }, 5000);
    }
    function pauseNewsSlider() { newsPaused = true; }
    function resumeNewsSlider() { newsPaused = false; }

    function getPublicationCounts() {
      return {
        total: publicationsData.length,
        published: publicationsData.filter((p) => p.status === 'published').length,
        accepted: publicationsData.filter((p) => p.status === 'accepted').length,
        review: publicationsData.filter((p) => p.status === 'under-review').length,
        conference: publicationsData.filter((p) => p.status === 'conference').length,
      };
    }

    function animateCount(el, target) {
      const duration = 650;
      const start = performance.now();
      function step(now) {
        const p = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(eased * target);
        if (p < 1) requestAnimationFrame(step);
        else el.textContent = target;
      }
      requestAnimationFrame(step);
    }

    function renderAutoPubStats(animate = false) {
      const grid = document.getElementById('auto-pub-stats-grid');
      if (!grid) return;
      const pubsReady = dataLoadState.publications === 'ready';
      const resReady = dataLoadState.research === 'ready';
      const counts = getPublicationCounts();
      const activeResearchCount = researchData.filter((r) => r.status === 'active').length;
      const h = UI_TEXT[currentLang].home;

      const pubCards = [
        { filter: 'All', label: h.statTotal, value: counts.total, icon: 'fa-book', href: 'publications.html?filter=All' },
        { filter: 'published', label: h.statPublished, value: counts.published, icon: 'fa-check-circle', href: 'publications.html?filter=published' },
        { filter: 'accepted', label: h.statAccepted, value: counts.accepted, icon: 'fa-award', href: 'publications.html?filter=accepted' },
        { filter: 'under-review', label: h.statReview, value: counts.review, icon: 'fa-hourglass-half', href: 'publications.html?filter=under-review' },
        { filter: 'conference', label: h.statConf, value: counts.conference, icon: 'fa-users', href: 'publications.html?filter=conference' },
      ];

      grid.innerHTML = pubCards.map((c) => `
        <button
          type="button"
          onclick="window.location.href='${c.href}';"
          class="pub-stat-tab-item lift-card group relative flex items-center justify-between sm:justify-center gap-3 px-4 py-3.5 rounded-2xl transition-all duration-300"
        >
          <span class="flex items-center gap-2.5 min-w-0">
            <span class="pub-stat-icon w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0">
              <i class="fas ${c.icon} text-xs"></i>
            </span>
            <span class="pub-stat-label text-xs sm:text-sm font-extrabold truncate">${c.label}</span>
          </span>
          <span class="auto-stat-num pub-stat-count px-3 py-1 rounded-full text-sm sm:text-base font-extrabold tabular-nums shrink-0" data-target="${c.value}">
            ${!pubsReady ? '…' : (animate ? 0 : c.value)}
          </span>
        </button>
      `).join('');

      if (animate && pubsReady) {
        grid.querySelectorAll('.auto-stat-num').forEach((el) => {
          animateCount(el, parseInt(el.dataset.target, 10) || 0);
        });
      }

      const impactEl = document.getElementById('impact-stats-grid');
      if (impactEl) {
        const impacts = [
          { icon: 'fa-bolt', value: resReady ? String(activeResearchCount) : '…', label: h.impactActive || 'Active Projects', href: 'research.html' },
          { icon: 'fa-flask', value: resReady ? String(researchData.length) : '…', label: h.impactProjects, href: 'research.html' },
          { icon: 'fa-user-graduate', value: dataLoadState.settings === 'ready' ? String(siteSettings.impact_students || '20+') : '…', label: h.impactStudents, href: 'team.html' },
          { icon: 'fa-globe', value: dataLoadState.settings === 'ready' ? String(siteSettings.impact_collab || '2') : '…', label: h.impactCollab, href: 'about.html' },
        ];
        impactEl.innerHTML = impacts.map((im) => `
          <button
            type="button"
            onclick="window.location.href='${im.href}';"
            class="pub-impact-tab-item lift-card px-5 py-4 rounded-2xl flex items-center justify-between gap-3.5 text-start transition-all duration-300"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div class="pub-stat-icon w-10 h-10 rounded-full flex items-center justify-center shrink-0">
                <i class="fas ${im.icon} text-sm"></i>
              </div>
              <div class="pub-stat-label text-xs sm:text-sm font-extrabold leading-snug">${im.label}</div>
            </div>
            <div class="pub-stat-count px-3.5 py-1 rounded-full text-base sm:text-lg font-extrabold tabular-nums shrink-0">${im.value}</div>
          </button>
        `).join('');
      }
    }

    function renderAboutOrgChart() {
      if (!document.getElementById('about-org-chart')) return;
      const intro = UI_TEXT[currentLang].aboutIntro;
      const o = UI_TEXT[currentLang].orgChart;
      const lead = teamData.lead;
      const advisors = Array.isArray(teamData.advisors) ? teamData.advisors : [];
      const assistants = Array.isArray(teamData.assistants) ? teamData.assistants : [];
      const students = Array.isArray(teamData.students) ? teamData.students : [];
      const graduates = Array.isArray(teamData.graduates) ? teamData.graduates : [];

      const introEl = document.getElementById('about-intro-section');
      if (introEl && intro) {
        introEl.innerHTML = `
          <div class="lift-card max-w-4xl mx-auto rounded-3xl p-7 sm:p-10 bg-white dark:bg-navy-850 border border-slate-200 dark:border-gold-500/30 border-s-4 border-s-gold-500 shadow-xl space-y-5">
            <div class="flex flex-wrap items-center gap-3">
              <span class="w-11 h-11 rounded-2xl bg-gradient-to-br from-sapphire-700 to-sapphire-500 text-gold-300 flex items-center justify-center shadow-md shrink-0">
                <i class="fas fa-dna text-lg"></i>
              </span>
              <div>
                <span class="inline-block text-[11px] font-extrabold uppercase tracking-widest text-gold-600 dark:text-gold-400">${intro.badge}</span>
                <h2 class="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-snug">${intro.heading}</h2>
              </div>
            </div>
            <div class="space-y-4 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed">
              <p>${intro.p1}</p>
              <p>${intro.p2}</p>
            </div>
          </div>
        `;
      }

      const orgChartEl = document.getElementById('about-org-chart');
      if (dataLoadState.team === 'loading') {
        orgChartEl.innerHTML = renderLoadingBox();
        return;
      }
      if (dataLoadState.team === 'error') {
        orgChartEl.innerHTML = renderErrorRetryBox();
        return;
      }
      if (!lead && !advisors.length && !assistants.length && !students.length && !graduates.length) {
        orgChartEl.innerHTML = '';
        return;
      }

      const advisorLabel = advisors.length > 1 ? (o.tierAdvisors || o.tierAdvisor) : (o.tierAdvisor || 'Academic Advisor');

      orgChartEl.innerHTML = `
        <div class="flex flex-col items-center">
          <div class="flex items-center gap-4 w-full max-w-3xl mb-8">
            <div class="h-px flex-1 bg-gradient-to-r from-transparent via-gold-500/50 to-sapphire-500/50"></div>
            <span class="px-5 py-1.5 rounded-full text-xs sm:text-sm font-extrabold uppercase tracking-widest bg-gold-500/15 text-gold-600 dark:text-gold-400 border border-gold-500/35">
              ${intro ? intro.chartTitle : 'Organizational Chart'}
            </span>
            <div class="h-px flex-1 bg-gradient-to-l from-transparent via-gold-500/50 to-sapphire-500/50"></div>
          </div>

          <div class="px-8 py-5 rounded-3xl bg-gradient-to-r from-navy-900 via-navy-850 to-navy-900 text-white border-2 border-gold-400/75 shadow-2xl text-center max-w-lg w-full">
            <div class="text-xl sm:text-2xl font-extrabold tracking-tight">
              BIOHEALTH <span class="gold-shimmer-text">HUB</span>
            </div>
            <p class="text-xs sm:text-sm font-semibold text-slate-300 mt-1">${o.rootSub}</p>
          </div>

          ${lead ? `
            <div class="w-0.5 h-10 org-line-v"></div>
            <div class="text-[11px] font-extrabold uppercase tracking-widest text-gold-600 dark:text-gold-400 mb-2">${o.tier1}</div>
            <button onclick="openMemberModal('${lead.id}')" class="lift-card px-7 py-5 rounded-2xl bg-white dark:bg-navy-850 border-2 border-sapphire-600/60 shadow-lg text-center max-w-md w-full group">
              <div class="w-12 h-12 mx-auto mb-2.5 rounded-xl bg-gradient-to-br from-sapphire-700 to-gold-500 text-white font-extrabold text-sm flex items-center justify-center shadow">
                ${escapeHtml(lead.initials)}
              </div>
              <div class="text-lg font-extrabold text-slate-900 dark:text-white group-hover:text-sapphire-700 dark:group-hover:text-sapphire-400 transition">${escapeHtml(lead.name)}</div>
              <div class="text-xs font-semibold text-sapphire-700 dark:text-sapphire-400 mt-0.5">${escapeHtml(lead.shortRole || lead.role)}</div>
            </button>
          ` : ''}

          ${advisors.length ? `
            <div class="w-0.5 h-10 org-line-v"></div>
            <div class="text-[11px] font-extrabold uppercase tracking-widest text-teal-600 dark:text-teal-300 mb-2">${advisorLabel}</div>
            ${advisors.length === 1 ? `
              <button onclick="openMemberModal('${advisors[0].id}')" class="lift-card px-7 py-5 rounded-2xl bg-white dark:bg-navy-850 border-2 border-teal-500/55 shadow-lg text-center max-w-md w-full group">
                <div class="w-11 h-11 mx-auto mb-2.5 rounded-xl bg-gradient-to-br from-teal-600 to-sapphire-600 text-gold-300 font-extrabold text-sm flex items-center justify-center shadow">
                  ${escapeHtml(advisors[0].initials)}
                </div>
                <div class="text-lg font-extrabold text-slate-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-300 transition">${escapeHtml(advisors[0].name)}</div>
                <div class="text-xs font-semibold text-teal-700 dark:text-teal-300 mt-0.5">${escapeHtml(advisors[0].shortRole || advisors[0].role)}</div>
              </button>
            ` : `
              <div class="w-full max-w-3xl flex flex-col items-center">
                <div class="hidden md:block w-1/2 h-0.5 org-line-h"></div>
                <div class="hidden md:flex w-1/2 justify-between">
                  <div class="w-0.5 h-6 org-line-v"></div>
                  <div class="w-0.5 h-6 org-line-v"></div>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-5 w-full">
                  ${advisors.map((adv) => `
                    <button onclick="openMemberModal('${adv.id}')" class="lift-card px-6 py-5 rounded-2xl bg-white dark:bg-navy-850 border-2 border-teal-500/50 shadow-md text-center group">
                      <div class="w-11 h-11 mx-auto mb-2 rounded-xl bg-gradient-to-br from-teal-600 to-sapphire-600 text-gold-300 font-extrabold text-xs flex items-center justify-center shadow">
                        ${escapeHtml(adv.initials)}
                      </div>
                      <div class="text-base font-extrabold text-slate-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-300 transition">${escapeHtml(adv.name)}</div>
                      <div class="text-xs font-semibold text-teal-700 dark:text-teal-300 mt-0.5">${escapeHtml(adv.shortRole || adv.role)}</div>
                    </button>
                  `).join('')}
                </div>
              </div>
            `}
          ` : ''}

          ${assistants.length ? `
            <div class="w-0.5 h-10 org-line-v"></div>
            <div class="text-[11px] font-extrabold uppercase tracking-widest text-sapphire-700 dark:text-sapphire-400 mb-2">${o.tier2}</div>
            <div class="w-full max-w-3xl flex flex-col items-center">
              ${assistants.length > 1 ? `
                <div class="hidden md:block w-1/2 h-0.5 org-line-h"></div>
                <div class="hidden md:flex w-1/2 justify-between">
                  <div class="w-0.5 h-6 org-line-v"></div>
                  <div class="w-0.5 h-6 org-line-v"></div>
                </div>
              ` : ''}
              <div class="grid grid-cols-1 ${assistants.length > 1 ? 'md:grid-cols-2' : 'max-w-md'} gap-5 w-full">
                ${assistants.map((a) => `
                  <button onclick="openMemberModal('${a.id}')" class="lift-card px-6 py-5 rounded-2xl bg-white dark:bg-navy-850 border-2 border-gold-500/65 shadow-lg text-center group">
                    <div class="w-11 h-11 mx-auto mb-2 rounded-xl bg-gradient-to-br from-gold-500/25 to-sapphire-600/20 text-gold-600 dark:text-gold-300 border border-gold-500/50 font-extrabold text-xs flex items-center justify-center shadow-sm">
                      ${escapeHtml(a.initials)}
                    </div>
                    <div class="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white group-hover:text-sapphire-700 dark:group-hover:text-sapphire-400 transition">${escapeHtml(a.name)}</div>
                    <div class="text-xs font-bold text-gold-600 dark:text-gold-400 mt-0.5">${escapeHtml(a.role)}</div>
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}

          ${students.length ? `
            <div class="w-0.5 h-10 org-line-v"></div>
            <div class="text-[11px] font-extrabold uppercase tracking-widest text-gold-600 dark:text-gold-400 mb-2">${o.tier3}</div>
            <div class="w-full max-w-5xl flex flex-col items-center">
              <div class="hidden lg:block w-3/4 h-0.5 org-line-h"></div>
              <div class="hidden lg:flex w-3/4 justify-between">
                <div class="w-0.5 h-6 org-line-v"></div>
                <div class="w-0.5 h-6 org-line-v"></div>
                <div class="w-0.5 h-6 org-line-v"></div>
                <div class="w-0.5 h-6 org-line-v"></div>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
                ${students.map((s) => `
                  <button onclick="openMemberModal('${s.id}')" class="lift-card px-4 py-5 rounded-2xl bg-white dark:bg-navy-850 border border-sapphire-500/35 shadow-md text-center group">
                    <div class="w-10 h-10 mx-auto mb-2 rounded-full bg-sapphire-600/15 text-sapphire-700 dark:text-sapphire-400 border border-sapphire-500/35 font-extrabold text-xs flex items-center justify-center">
                      ${escapeHtml(s.initials)}
                    </div>
                    <div class="text-sm font-extrabold text-slate-900 dark:text-white group-hover:text-sapphire-700 dark:group-hover:text-sapphire-400 transition leading-snug">${escapeHtml(s.name)}</div>
                    <div class="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-1">${UI_TEXT[currentLang].teamLabels.studentRole}</div>
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}

          ${graduates.length ? `
            <div class="w-0.5 h-10 org-line-v"></div>
            <div class="text-[11px] font-extrabold uppercase tracking-widest text-sapphire-700 dark:text-sapphire-400 mb-2">${o.tier4}</div>
            <div class="w-full max-w-4xl flex flex-col items-center">
              <div class="hidden md:block w-2/3 h-0.5 org-line-h"></div>
              <div class="hidden md:flex w-2/3 justify-between">
                <div class="w-0.5 h-6 org-line-v"></div>
                <div class="w-0.5 h-6 org-line-v"></div>
                <div class="w-0.5 h-6 org-line-v"></div>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full">
                ${graduates.map((g) => `
                  <button onclick="openMemberModal('${g.id}')" class="lift-card px-5 py-5 rounded-2xl bg-white dark:bg-navy-850 border border-gold-500/45 shadow-md text-center group">
                    <div class="w-10 h-10 mx-auto mb-2 rounded-full bg-gold-500/15 text-gold-600 dark:text-gold-400 border border-gold-500/40 font-extrabold text-xs flex items-center justify-center">
                      ${escapeHtml(g.initials)}
                    </div>
                    <div class="text-sm font-extrabold text-slate-900 dark:text-white group-hover:text-sapphire-700 dark:group-hover:text-sapphire-400 transition leading-snug">${escapeHtml(g.name)}</div>
                    <div class="text-[11px] font-semibold text-gold-600 dark:text-gold-400 mt-1">${escapeHtml(g.role)}${g.gradYear ? ' • ' + escapeHtml(g.gradYear) : ''}</div>
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <p class="mt-8 text-xs font-semibold text-slate-500 dark:text-slate-400 text-center">${o.hint}</p>
        </div>
      `;
    }

    function findMemberById(id) {
      const sid = String(id || '');
      if (teamData.lead && String(teamData.lead.id) === sid) return teamData.lead;
      return (teamData.advisors || []).find((m) => String(m.id) === sid)
        || (teamData.assistants || []).find((m) => String(m.id) === sid)
        || (teamData.students || []).find((m) => String(m.id) === sid)
        || (teamData.graduates || []).find((m) => String(m.id) === sid);
    }

    function openMemberModal(id) {
      const m = findMemberById(id);
      if (!m) return;
      const lbl = UI_TEXT[currentLang].teamLabels;
      const o = UI_TEXT[currentLang].orgChart;

      const tierMeta = {
        1: { label: lbl.tier1, accent: 'gold', icon: 'fa-crown', ring: 'from-amber-400 via-gold-300 to-orange-500' },
        5: { label: lbl.tierAdvisor || 'Academic Advisor', accent: 'teal', icon: 'fa-user-tie', ring: 'from-teal-400 via-sky-400 to-gold-400' },
        2: { label: lbl.tier2, accent: 'assistant', icon: 'fa-flask', ring: 'from-gold-400 via-emerald-400 to-sky-400' },
        3: { label: lbl.tier3, accent: 'blue', icon: 'fa-user-graduate', ring: 'from-sapphire-600 via-sky-400 to-blue-500' },
        4: { label: lbl.tier4, accent: 'grad', icon: 'fa-award', ring: 'from-gold-500 via-gold-300 to-sapphire-500' },
      }[m.tier] || { label: m.role || '', accent: 'blue', icon: 'fa-user', ring: 'from-gold-400 to-sapphire-500' };

      const infoText = getLocalizedField(m.information);
      const skillsArr = Array.isArray(m.skills) && m.skills.length
        ? m.skills
        : (Array.isArray(m.skillsList) && m.skillsList.length
            ? m.skillsList
            : (typeof m.skills === 'string' && m.skills.trim()
                ? m.skills.split(/,(?![^()]*\))/).map((s) => s.trim()).filter(Boolean)
                : []));
      const expertiseLines = String(m.expertise || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const bioArr = Array.isArray(m.biography) ? m.biography.filter(Boolean) : [];
      const posArr = Array.isArray(m.positions) ? m.positions.filter(Boolean) : [];
      const comArr = Array.isArray(m.committees) ? m.committees.filter(Boolean) : [];
      const eduArr = Array.isArray(m.education) ? m.education.filter(Boolean) : [];
      const roleDisplay = m.tier === 3 ? (m.role || lbl.studentRole) : (m.role || '');

      const chartNodes = [];
      const pushNode = (dotColor, bodyHtml) => {
        const idx = chartNodes.length;
        chartNodes.push(`
          <div class="profile-chart-node" style="--node-i:${idx}">
            <span class="profile-chart-dot ${dotColor}" aria-hidden="true"></span>
            <span class="profile-chart-branch" aria-hidden="true"></span>
            ${bodyHtml}
          </div>
        `);
      };

      if (infoText) {
        pushNode('profile-dot-gold', `
          <div class="profile-chart-card border-gold-500/45 bg-gold-500/[0.08] dark:bg-gold-500/10">
            <div class="profile-node-head text-gold-700 dark:text-gold-300">
              <i class="fas fa-graduation-cap text-xs"></i>
              <span>${lbl.information}</span>
            </div>
            <p class="text-xs sm:text-sm font-bold text-gold-700 dark:text-gold-200 leading-relaxed">${escapeHtml(infoText)}</p>
          </div>
        `);
      }

      if (m.interests) {
        pushNode('profile-dot-blue', `
          <div class="profile-chart-card">
            <div class="profile-node-head text-sapphire-700 dark:text-sapphire-400">
              <i class="fas fa-compass text-xs"></i>
              <span>${lbl.interests}</span>
            </div>
            <p class="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">${escapeHtml(m.interests)}</p>
          </div>
        `);
      }

      if (expertiseLines.length) {
        pushNode('profile-dot-gold', `
          <div class="profile-chart-card border-gold-500/45 bg-gold-500/[0.06] dark:bg-gold-500/[0.08]">
            <div class="profile-node-head text-gold-600 dark:text-gold-400">
              <i class="fas fa-star text-xs"></i>
              <span>${lbl.expertise}</span>
            </div>
            <ul class="space-y-1.5 text-xs sm:text-[13px] list-none p-0 m-0">
              ${expertiseLines.map((ln) => `
                <li class="expertise-bullet-row flex items-start gap-2 leading-snug">
                  <span class="w-1.5 h-1.5 rounded-full bg-gold-500 dark:bg-gold-400 mt-[6px] shrink-0"></span>
                  <span class="flex-1">${formatExpertiseLine(ln)}</span>
                </li>
              `).join('')}
            </ul>
          </div>
        `);
      }

      if (skillsArr.length) {
        pushNode('profile-dot-blue', `
          <div class="profile-chart-card">
            <div class="profile-node-head text-sapphire-700 dark:text-sapphire-400">
              <i class="fas fa-tools text-xs"></i>
              <span>${(m.tier === 1 || m.tier === 5) ? lbl.skillsTitle : lbl.skills}</span>
            </div>
            <div class="flex flex-wrap gap-1.5">
              ${skillsArr.map((sk, ci) => `<span class="profile-skill-chip px-3 py-1 rounded-full text-xs font-bold bg-white dark:bg-navy-900 text-slate-700 dark:text-slate-200 border border-gold-500/40 shadow-sm" style="--chip-i:${ci}">${escapeHtml(sk)}</span>`).join('')}
            </div>
          </div>
        `);
      }

      if (m.project) {
        pushNode('profile-dot-gold', `
          <div class="profile-chart-card">
            <div class="profile-node-head text-sapphire-700 dark:text-sapphire-400">
              <i class="fas fa-book-open text-xs text-gold-500"></i>
              <span>${m.tier === 3 ? lbl.studentProject : lbl.project}</span>
            </div>
            <p class="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 leading-relaxed">${escapeHtml(m.project)}</p>
          </div>
        `);
      }

      if (m.focus) {
        pushNode('profile-dot-blue', `
          <div class="profile-chart-card">
            <div class="profile-node-head text-gold-600 dark:text-gold-400">
              <i class="fas fa-bullseye text-xs"></i>
              <span>${lbl.focus}</span>
            </div>
            <p class="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">${escapeHtml(m.focus)}</p>
          </div>
        `);
      }

      if (bioArr.length) {
        pushNode('profile-dot-gold', `
          <div class="profile-chart-card">
            <div class="profile-node-head text-slate-900 dark:text-white">
              <i class="fas fa-user-circle text-xs text-gold-500"></i>
              <span>${lbl.bioTitle}</span>
            </div>
            <div class="bio-prose space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              ${bioArr.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
            </div>
          </div>
        `);
      }

      if (posArr.length || comArr.length || eduArr.length) {
        pushNode('profile-dot-blue', `
          <div class="profile-chart-grid grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs sm:text-sm">
            ${posArr.length ? `<div class="profile-chart-card space-y-2"><h5 class="font-extrabold text-sapphire-700 dark:text-sapphire-400 flex items-center gap-1.5"><i class="fas fa-briefcase text-gold-500 text-xs"></i><span>${lbl.positionsTitle}</span></h5><ul class="space-y-1.5 text-slate-600 dark:text-slate-300">${posArr.map((x) => `<li>• ${escapeHtml(x)}</li>`).join('')}</ul></div>` : ''}
            ${comArr.length ? `<div class="profile-chart-card space-y-2"><h5 class="font-extrabold text-sapphire-700 dark:text-sapphire-400 flex items-center gap-1.5"><i class="fas fa-users text-gold-500 text-xs"></i><span>${lbl.committeesTitle}</span></h5><ul class="space-y-1.5 text-slate-600 dark:text-slate-300">${comArr.map((x) => `<li>• ${escapeHtml(x)}</li>`).join('')}</ul></div>` : ''}
            ${eduArr.length ? `<div class="profile-chart-card space-y-2"><h5 class="font-extrabold text-sapphire-700 dark:text-sapphire-400 flex items-center gap-1.5"><i class="fas fa-graduation-cap text-gold-500 text-xs"></i><span>${lbl.educationTitle}</span></h5><ul class="space-y-1.5 text-slate-600 dark:text-slate-300">${eduArr.map((x) => `<li>• ${escapeHtml(x)}</li>`).join('')}</ul></div>` : ''}
          </div>
        `);
      }

      const contactsHtml = renderIconOnlyContacts(m, m.tier === 2);
      const closeLabel = currentLang === 'da' ? 'بستن' : (currentLang === 'ps' ? 'تړل' : 'Close');

      document.getElementById('member-modal-body').innerHTML = `
        <div class="member-chart-dossier space-y-6 overflow-hidden">
          <div class="bhh-dossier-sheen" aria-hidden="true"></div>

          <!-- Top Profile Chart Banner -->
          <div class="member-chart-hero relative overflow-hidden rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-navy-900 via-navy-850 to-sapphire-700 text-white border border-gold-400/45 shadow-xl">
            <div class="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-start">
              <div class="member-chart-portrait p-[3px] rounded-2xl bg-gradient-to-br ${tierMeta.ring} shadow-lg shrink-0">
                <div class="relative w-24 h-28 sm:w-28 sm:h-32 rounded-[0.85rem] overflow-hidden bg-navy-950 flex items-center justify-center">
                  <span class="text-2xl font-extrabold text-gold-300 select-none">${escapeHtml(m.initials || 'BH')}</span>
                  ${m.photo ? `<img src="${escapeHtml(m.photo)}" alt="${escapeHtml(m.name)}" class="absolute inset-0 w-full h-full object-cover" style="object-position: top center;" onerror="this.style.display='none'" />` : ''}
                </div>
              </div>
              <div class="member-chart-hero-info flex-1 min-w-0 space-y-2">
                <div class="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold bg-gold-400/20 text-gold-300 border border-gold-400/50">
                    <i class="fas ${tierMeta.icon} text-[10px]"></i>
                    <span>${tierMeta.label}</span>
                  </span>
                  <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold tracking-widest ${Number(m.tier) === 5 ? 'bg-teal-400/20 text-teal-200 border border-teal-300/50' : 'bg-white/10 text-gold-200 border border-gold-400/45'}" dir="ltr" title="${Number(m.tier) === 5 ? 'India' : 'Afghanistan'}">${Number(m.tier) === 5 ? 'IN' : 'AF'}</span>
                  ${m.gradYear ? `<span class="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-extrabold bg-white/15 text-sky-200 border border-white/25">${lbl.gradYear} ${escapeHtml(m.gradYear)}</span>` : ''}
                </div>
                <h3 class="text-2xl sm:text-3xl font-extrabold text-white leading-tight">${escapeHtml(m.name)}</h3>
                ${roleDisplay ? `<p class="text-xs sm:text-sm font-bold text-sky-200">${escapeHtml(roleDisplay)}</p>` : ''}
                ${m.department ? `<p class="text-xs font-semibold text-gold-200/90">${escapeHtml(m.department)}</p>` : ''}
                ${contactsHtml ? `<div class="pt-2 flex justify-center sm:justify-start">${contactsHtml}</div>` : ''}
              </div>
            </div>
          </div>

          <!-- Self-Drawing Animated Connected Chart Timeline -->
          ${chartNodes.length ? `
            <div class="profile-chart-spine">
              <span class="profile-spine-beam" aria-hidden="true"></span>
              ${chartNodes.join('')}
            </div>
          ` : ''}

          <!-- Bottom Action Bar -->
          <div class="pt-4 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div>${contactsHtml}</div>
            ${currentTab !== 'team' ? `
              <button type="button" onclick="closeModal('member-modal'); switchTab('team', '${m.id}')" class="px-5 py-2.5 rounded-full text-xs font-extrabold bg-sapphire-700 text-white hover:bg-gold-500 hover:text-slate-950 transition shadow">
                ${o.viewInTeam}
              </button>
            ` : `
              <button type="button" onclick="closeModal('member-modal')" class="px-5 py-2.5 rounded-full text-xs font-extrabold bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-white hover:bg-gold-500 hover:text-slate-950 transition">
                ${closeLabel}
              </button>
            `}
          </div>
        </div>
      `;
      openModal('member-modal');
    }

    function buildLightningButton(targetId, btnId, moreText, lessText) {
      return `
        <div class="mt-3.5 flex justify-center">
          <button
            type="button"
            id="${btnId}"
            data-more="${escapeHtml(moreText)}"
            data-less="${escapeHtml(lessText)}"
            data-expanded="0"
            onclick="toggleLightningReveal('${targetId}', '${btnId}')"
            class="lightning-more-btn"
          >
            <i class="fas fa-bolt text-sky-200 text-[11px]"></i>
            <span class="btn-label">${escapeHtml(moreText)}</span>
            <span class="lightning-spark-emitter" aria-hidden="true">
              <span class="lightning-spark ls-1"></span>
              <span class="lightning-spark ls-2"></span>
              <span class="lightning-spark ls-3"></span>
              <span class="lightning-spark ls-4"></span>
              <span class="lightning-spark ls-5"></span>
              <span class="lightning-spark ls-6"></span>
            </span>
          </button>
        </div>
      `;
    }

    function toggleLightningReveal(targetId, btnId) {
      const target = document.getElementById(targetId);
      const btn = document.getElementById(btnId);
      if (!target || !btn) return;
      const expanded = btn.dataset.expanded === '1';
      if (target.dataset.mode === 'clamp') {
        target.classList.toggle('line-clamp-1', expanded);
      } else {
        target.classList.toggle('hidden', expanded);
      }
      btn.dataset.expanded = expanded ? '0' : '1';
      const labelEl = btn.querySelector('.btn-label');
      if (labelEl) labelEl.textContent = expanded ? btn.dataset.more : btn.dataset.less;
    }

    function formatExpertiseLine(line) {
      const clean = String(line || '').replace(/^[-•*▪]+\s*/, '').trim();
      const idx = clean.indexOf(':');
      if (idx > 0) {
        const primary = escapeHtml(clean.slice(0, idx).trim());
        const spec = escapeHtml(clean.slice(idx + 1).trim());
        return `<span class="font-extrabold text-gold-700 dark:text-gold-300">${primary}:</span> <span class="font-medium text-slate-700 dark:text-gold-200/90">${spec}</span>`;
      }
      return `<span class="font-semibold text-gold-700 dark:text-gold-300">${escapeHtml(clean)}</span>`;
    }

    function renderGoldExpertiseBox(rawExpertise, lbl) {
      const lines = String(rawExpertise || '')
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (!lines.length) return '';
      const renderItem = (ln) => `
        <li class="expertise-bullet-row flex items-start gap-2 leading-snug">
          <span class="w-1.5 h-1.5 rounded-full bg-gold-500 dark:bg-gold-400 mt-[6px] shrink-0"></span>
          <span class="flex-1">${formatExpertiseLine(ln)}</span>
        </li>`;
      const visibleInit = lines.slice(0, 2);
      const restLines = lines.slice(2);
      return `
        <div class="expertise-card-box p-3.5 sm:p-4 rounded-2xl bg-gold-500/[0.08] dark:bg-gold-500/10 border border-gold-500/45 text-start">
          <div class="text-[11px] font-extrabold uppercase tracking-wider text-gold-600 dark:text-gold-400 mb-2 flex items-center gap-1.5">
            <i class="fas fa-star text-[10px]"></i>
            <span>${lbl.expertise}</span>
          </div>
          <ul class="space-y-1.5 text-xs sm:text-[13px] list-none p-0 m-0">
            ${visibleInit.map(renderItem).join('')}
          </ul>
          ${restLines.length ? `
            <ul id="pi-expertise-more" data-mode="list" class="hidden mt-1.5 pt-2 border-t border-gold-500/25 space-y-1.5 text-xs sm:text-[13px] list-none p-0 m-0">
              ${restLines.map(renderItem).join('')}
            </ul>
            ${buildLightningButton('pi-expertise-more', 'pi-expertise-btn', lbl.seeMore, lbl.seeLess)}
          ` : ''}
        </div>
      `;
    }

    function renderAssistantProjectAndInfoBox(memberId, projectText, infoText, lbl) {
      if (!projectText && !infoText) return '';
      const safeId = String(memberId).replace(/[^a-zA-Z0-9_-]/g, '');
      const targetId = `asst-extra-${safeId}`;
      const btnId = `asst-extra-btn-${safeId}`;
      return `
        <div class="w-full mt-3 p-4 rounded-2xl bg-pearl dark:bg-navy-900/70 border border-gold-500/40 text-start">
          <div class="text-[11px] font-extrabold uppercase tracking-wider text-sapphire-700 dark:text-sapphire-400 text-center">
            ${lbl.project}
          </div>
          <div id="${targetId}" data-mode="list" class="hidden mt-3 space-y-3">
            ${projectText ? `
              <p class="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">${escapeHtml(projectText)}</p>
            ` : ''}
            ${infoText ? `
              <div class="p-3.5 rounded-xl bg-gold-500/[0.08] dark:bg-gold-500/10 border border-gold-500/40">
                <div class="text-[11px] font-extrabold uppercase tracking-wider text-gold-600 dark:text-gold-300 mb-1 flex items-center gap-1.5">
                  <i class="fas fa-graduation-cap text-xs"></i>
                  <span>${lbl.information}</span>
                </div>
                <p class="text-xs sm:text-sm font-bold text-gold-600 dark:text-gold-300 leading-relaxed">${escapeHtml(infoText)}</p>
              </div>
            ` : ''}
          </div>
          ${buildLightningButton(targetId, btnId, lbl.seeMore, lbl.seeLess)}
        </div>
      `;
    }

    function buildCountryCornerBadge(tier) {
      const isIndia = Number(tier) === 5;
      const code = isIndia ? 'IN' : 'AF';
      const title = isIndia ? 'India' : 'Afghanistan';
      const cls = isIndia ? 'team-country-badge team-country-in' : 'team-country-badge team-country-af';
      return `
        <span class="${cls}" dir="ltr" title="${title}" aria-label="${title}">
          <span class="team-country-dot" aria-hidden="true"></span>
          <span class="team-country-code">${code}</span>
        </span>
      `;
    }

    function buildTeamSeeMoreBtn(memberId, variant, labelText) {
      if (variant === 'advisor' || variant === 'assistant') {
        const outerCls = variant === 'assistant'
          ? 'team-seemore-ornate team-seemore-assistant'
          : 'team-seemore-ornate team-seemore-teal';
        return `
          <button
            type="button"
            onclick="event.stopPropagation(); openMemberModal('${escapeHtml(memberId)}')"
            class="${outerCls}"
          >
            <span class="team-seemore-ornate-inner">
              <span class="team-seemore-spark" aria-hidden="true"></span>
              <span>${escapeHtml(labelText)}</span>
              <span class="team-seemore-arrow" aria-hidden="true">
                <i class="fas fa-chevron-down"></i>
              </span>
            </span>
          </button>
        `;
      }
      const clsMap = {
        pi: 'team-seemore-btn team-seemore-gold',
        student: 'team-seemore-btn team-seemore-blue',
        grad: 'team-seemore-btn team-seemore-gold-soft',
      };
      const cls = clsMap[variant] || 'team-seemore-btn';
      return `
        <button
          type="button"
          onclick="event.stopPropagation(); openMemberModal('${escapeHtml(memberId)}')"
          class="${cls}"
        >
          <span>${escapeHtml(labelText)}</span>
          <span class="team-seemore-arrow" aria-hidden="true">
            <i class="fas fa-arrow-down text-[11px]"></i>
          </span>
        </button>
      `;
    }

    function renderTeam() {
      const teamEl = document.getElementById('team-sections');
      if (!teamEl) return;
      if (dataLoadState.team === 'loading') {
        teamEl.innerHTML = renderLoadingBox();
        return;
      }
      if (dataLoadState.team === 'error') {
        teamEl.innerHTML = renderErrorRetryBox();
        return;
      }
      const lbl = UI_TEXT[currentLang].teamLabels;
      const lead = teamData.lead;
      const advisors = Array.isArray(teamData.advisors) ? teamData.advisors : [];
      const assistants = Array.isArray(teamData.assistants) ? teamData.assistants : [];
      const students = Array.isArray(teamData.students) ? teamData.students : [];
      const graduates = Array.isArray(teamData.graduates) ? teamData.graduates : [];

      if (!lead && !advisors.length && !assistants.length && !students.length && !graduates.length) {
        teamEl.innerHTML = '';
        return;
      }

      const advisorTitle = advisors.length > 1
        ? (lbl.tierAdvisors || lbl.tierAdvisor || 'Academic Advisors')
        : (lbl.tierAdvisor || 'Academic Advisor');

      const advisorGridCls = advisors.length === 1
        ? 'max-w-md mx-auto grid grid-cols-1 gap-7'
        : (advisors.length === 2
            ? 'max-w-3xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-7'
            : 'max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7');

      const assistantGridCls = assistants.length === 1
        ? 'max-w-md mx-auto grid grid-cols-1 gap-8'
        : (assistants.length === 2
            ? 'max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-8'
            : 'max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7');

      teamEl.innerHTML = `

        ${lead ? `
        <div class="space-y-6">
          <div class="text-center">
            <span class="pi-steady-glow inline-block px-5 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-widest text-gold-600 dark:text-gold-300 border">
              ${lbl.tier1}
            </span>
          </div>

          <article id="member-card-${escapeHtml(lead.id)}" class="relative lift-card max-w-4xl mx-auto rounded-3xl p-7 sm:p-9 bg-white dark:bg-navy-850 border border-slate-200 dark:border-white/10 shadow-xl grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            ${buildCountryCornerBadge(lead.tier)}

            <div class="md:col-span-4 flex justify-center py-4">
              <div class="rect-shadow-frame rect-motion-frame w-52 h-60">
                <span class="rect-corner-accent absolute -top-1.5 -start-1.5 w-4 h-4 border-t-2 border-s-2 border-gold-300 rounded-tl-md pointer-events-none z-20"></span>
                <span class="rect-corner-accent absolute -bottom-1.5 -end-1.5 w-4 h-4 border-b-2 border-e-2 border-sapphire-400 rounded-br-md pointer-events-none z-20"></span>
                <div class="relative z-10 w-full h-full rounded-[0.95rem] overflow-hidden bg-slate-100 dark:bg-navy-900 flex items-center justify-center">
                  <span class="text-4xl font-extrabold text-sapphire-700 dark:text-gold-400 select-none">${escapeHtml(lead.initials)}</span>
                  <img src="${escapeHtml(lead.photo)}" alt="${escapeHtml(lead.name)}" class="absolute inset-0 w-full h-full object-cover" style="object-position: top center;" onerror="this.style.display='none'" />
                  <div class="rect-sheen-layer"></div>
                </div>

                <div class="ember-emitter ember-emitter-frame" aria-hidden="true">
                  <span class="ember-particle em-1"></span>
                  <span class="ember-particle em-2 ember-hot ember-alt"></span>
                  <span class="ember-particle em-3"></span>
                  <span class="ember-particle em-4 ember-hot"></span>
                  <span class="ember-particle em-5 ember-alt"></span>
                  <span class="ember-particle em-6 ember-hot"></span>
                  <span class="ember-particle em-7"></span>
                  <span class="ember-particle em-8 ember-hot ember-alt"></span>
                  <span class="ember-particle em-9"></span>
                  <span class="ember-particle em-10 ember-hot"></span>
                  <span class="ember-particle em-11 ember-alt"></span>
                  <span class="ember-particle em-12"></span>
                </div>
              </div>
            </div>

            <div class="md:col-span-8 space-y-4 text-center md:text-start">
              <div>
                <h2 class="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">${escapeHtml(lead.name)}</h2>
                <p class="text-xs sm:text-sm font-bold text-sapphire-700 dark:text-sapphire-400 mt-1">${escapeHtml(lead.role)}</p>
              </div>

              ${lead.interests ? `
                <div class="p-4 rounded-2xl bg-pearl dark:bg-navy-900/70 border border-slate-200 dark:border-white/10 text-start">
                  <div class="text-[11px] font-extrabold uppercase tracking-wider text-sapphire-700 dark:text-sapphire-400 mb-1">${lbl.interests}</div>
                  <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">${escapeHtml(lead.interests)}</p>
                </div>
              ` : ''}

              ${renderGoldExpertiseBox(lead.expertise, lbl)}

              <div class="pt-2 flex justify-center md:justify-start">
                ${renderIconOnlyContacts(lead)}
              </div>
            </div>
          </article>
        </div>` : ''}

        ${advisors.length ? `
        <div class="space-y-6">
          <div class="text-center">
            <span class="advisor-steady-glow inline-block px-5 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-widest text-teal-700 dark:text-teal-200 border">
              ${advisorTitle}
            </span>
          </div>

          <div class="${advisorGridCls}">
            ${advisors.map((adv, idx) => `
              <article id="member-card-${escapeHtml(adv.id)}" onclick="openMemberModal('${escapeHtml(adv.id)}')" class="relative team-compact-card team-card-advisor lift-card cursor-pointer rounded-3xl p-7 bg-white dark:bg-navy-850 border border-teal-500/40 shadow-xl flex flex-col items-center text-center">
                ${buildCountryCornerBadge(5)}
                <div class="advisor-portrait-frame w-44 h-52 mt-1 mb-6">
                  <span class="rect-corner-accent absolute -top-1.5 -start-1.5 w-3.5 h-3.5 border-t-2 border-s-2 border-teal-300 rounded-tl-md pointer-events-none z-20"></span>
                  <span class="rect-corner-accent absolute -bottom-1.5 -end-1.5 w-3.5 h-3.5 border-b-2 border-e-2 border-gold-300 rounded-br-md pointer-events-none z-20"></span>
                  <div class="relative z-10 w-full h-full rounded-[0.95rem] overflow-hidden bg-slate-100 dark:bg-navy-900 flex items-center justify-center">
                    <span class="text-3xl font-extrabold text-teal-700 dark:text-gold-400 select-none">${escapeHtml(adv.initials)}</span>
                    <img src="${escapeHtml(adv.photo)}" alt="${escapeHtml(adv.name)}" loading="lazy" decoding="async" class="absolute inset-0 w-full h-full object-cover" style="object-position: top center;" onerror="this.style.display='none'" />
                    <div class="rect-sheen-layer"></div>
                  </div>
                </div>

                <span class="inline-block px-3.5 py-1 rounded-full text-[11px] font-extrabold bg-teal-500/15 text-teal-700 dark:text-teal-200 border border-teal-500/40">
                  ${escapeHtml(adv.role || lbl.tierAdvisor || 'Academic Advisor')}
                </span>
                <h3 class="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white mt-3 leading-snug">${escapeHtml(adv.name)}</h3>
                ${adv.department ? `<p class="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">${escapeHtml(adv.department)}</p>` : ''}

                <div class="mt-5">
                  ${buildTeamSeeMoreBtn(adv.id, 'advisor', lbl.seeMore)}
                </div>
              </article>
            `).join('')}
          </div>
        </div>` : ''}

        ${assistants.length ? `
        <div class="space-y-6">
          <div class="text-center">
            <span class="assistant-section-pill inline-block px-6 py-2 rounded-full text-xs sm:text-[13px] font-extrabold uppercase tracking-widest border">
              ${lbl.tier2}
            </span>
          </div>

          <div class="${assistantGridCls}">
            ${assistants.map((a, idx) => `
              <article id="member-card-${escapeHtml(a.id)}" onclick="openMemberModal('${escapeHtml(a.id)}')" class="relative team-compact-card team-card-assistant lift-card cursor-pointer rounded-3xl p-7 sm:p-8 bg-white dark:bg-navy-850 shadow-2xl flex flex-col items-center text-center">
                ${buildCountryCornerBadge(a.tier)}
                <div class="rect-shadow-frame rect-motion-frame rect-motion-delay-${(idx % 2) + 1} w-48 h-56 mt-1 mb-6">
                  <span class="rect-corner-accent absolute -top-1.5 -start-1.5 w-4 h-4 border-t-2 border-s-2 border-gold-300 rounded-tl-md pointer-events-none z-20"></span>
                  <span class="rect-corner-accent absolute -bottom-1.5 -end-1.5 w-4 h-4 border-b-2 border-e-2 border-sapphire-400 rounded-br-md pointer-events-none z-20"></span>
                  <div class="relative z-10 w-full h-full rounded-[0.95rem] overflow-hidden bg-slate-100 dark:bg-navy-900 flex items-center justify-center">
                    <span class="text-3xl font-extrabold text-sapphire-700 dark:text-gold-400 select-none">${escapeHtml(a.initials)}</span>
                    <img src="${escapeHtml(a.photo)}" alt="${escapeHtml(a.name)}" loading="lazy" decoding="async" class="absolute inset-0 w-full h-full object-cover" style="object-position: top center;" onerror="this.style.display='none'" />
                    <div class="rect-sheen-layer"></div>
                  </div>
                  <div class="ember-emitter ember-emitter-frame" aria-hidden="true">
                    <span class="ember-particle em-1" style="animation-delay:${(0.2 + idx * 0.5).toFixed(1)}s"></span>
                    <span class="ember-particle em-2 ember-hot ember-alt" style="animation-delay:${(1.3 + idx * 0.4).toFixed(1)}s"></span>
                    <span class="ember-particle em-3" style="animation-delay:${(2.2 + idx * 0.5).toFixed(1)}s"></span>
                    <span class="ember-particle em-4 ember-hot" style="animation-delay:${(0.7 + idx * 0.6).toFixed(1)}s"></span>
                    <span class="ember-particle em-5 ember-alt" style="animation-delay:${(1.7 + idx * 0.4).toFixed(1)}s"></span>
                    <span class="ember-particle em-6 ember-hot" style="animation-delay:${(2.8 + idx * 0.5).toFixed(1)}s"></span>
                    <span class="ember-particle em-7" style="animation-delay:${(0.5 + idx * 0.6).toFixed(1)}s"></span>
                    <span class="ember-particle em-8 ember-hot ember-alt" style="animation-delay:${(1.5 + idx * 0.4).toFixed(1)}s"></span>
                    <span class="ember-particle em-9" style="animation-delay:${(2.5 + idx * 0.5).toFixed(1)}s"></span>
                    <span class="ember-particle em-10 ember-hot" style="animation-delay:${(1.0 + idx * 0.5).toFixed(1)}s"></span>
                  </div>
                </div>

                <span class="assistant-role-flash inline-block px-4 py-1 rounded-full text-[11px] font-extrabold text-emerald-700 dark:text-sky-200 border border-emerald-400/70">
                  ${escapeHtml(a.role)}
                </span>
                <h3 class="text-2xl sm:text-[25px] font-extrabold text-slate-900 dark:text-white mt-3 leading-snug">${escapeHtml(a.name)}</h3>

                <div class="mt-5">
                  ${buildTeamSeeMoreBtn(a.id, 'assistant', lbl.seeMore)}
                </div>
              </article>
            `).join('')}
          </div>
        </div>` : ''}

        ${students.length ? `
        <div class="space-y-6">
          <div class="text-center">
            <span class="inline-block px-4 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-widest bg-gold-500/15 text-gold-600 dark:text-gold-400 border border-gold-500/35">
              ${lbl.tier3}
            </span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            ${students.map((s) => `
              <article id="member-card-${escapeHtml(s.id)}" onclick="openMemberModal('${escapeHtml(s.id)}')" class="relative team-compact-card lift-card cursor-pointer rounded-3xl p-6 sm:p-7 bg-white dark:bg-navy-850 border border-slate-200 dark:border-white/10 shadow-lg flex flex-col items-center text-center">
                ${buildCountryCornerBadge(s.tier)}
                <div class="student-ring-frame w-32 h-32">
                  <div class="relative w-full h-full rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 border-[3px] border-white dark:border-navy-850 flex items-center justify-center">
                    <span class="text-2xl font-extrabold text-sapphire-700 dark:text-gold-400 select-none">${escapeHtml(s.initials)}</span>
                    <img src="${escapeHtml(s.photo)}" alt="${escapeHtml(s.name)}" loading="lazy" decoding="async" class="absolute inset-0 w-full h-full object-cover" style="object-position: top center;" onerror="this.style.display='none'" />
                  </div>
                </div>
                <h3 class="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white mt-4 leading-snug">${escapeHtml(s.name)}</h3>
                <span class="text-xs font-bold text-sapphire-700 dark:text-sapphire-400 mt-1">${escapeHtml(lbl.studentRole)}</span>

                <div class="mt-5">
                  ${buildTeamSeeMoreBtn(s.id, 'student', lbl.seeMore)}
                </div>
              </article>
            `).join('')}
          </div>
        </div>` : ''}

        ${graduates.length ? `
        <div class="space-y-6">
          <div class="text-center">
            <span class="inline-block px-4 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-widest bg-sapphire-600/15 text-sapphire-700 dark:text-sapphire-400 border border-sapphire-500/30">
              ${lbl.tier4}
            </span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            ${graduates.map((g) => `
              <article id="member-card-${escapeHtml(g.id)}" onclick="openMemberModal('${escapeHtml(g.id)}')" class="relative team-compact-card lift-card cursor-pointer rounded-3xl p-6 sm:p-7 bg-white dark:bg-navy-850 border border-slate-200 dark:border-white/10 shadow-lg flex flex-col items-center text-center">
                ${buildCountryCornerBadge(g.tier)}
                <div class="student-ring-frame w-32 h-32">
                  <div class="relative w-full h-full rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 border-[3px] border-white dark:border-navy-850 flex items-center justify-center">
                    <span class="text-2xl font-extrabold text-sapphire-700 dark:text-gold-400 select-none">${escapeHtml(g.initials)}</span>
                    <img src="${escapeHtml(g.photo)}" alt="${escapeHtml(g.name)}" loading="lazy" decoding="async" class="absolute inset-0 w-full h-full object-cover" style="object-position: top center;" onerror="this.style.display='none'" />
                  </div>
                </div>
                <h3 class="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white mt-4 leading-snug">${escapeHtml(g.name)}</h3>
                <span class="text-xs font-bold text-sapphire-700 dark:text-sapphire-400 mt-1">${escapeHtml(g.role)}</span>
                ${g.gradYear ? `<span class="mt-1.5 px-3 py-0.5 rounded-full text-[11px] font-extrabold bg-gold-500/15 text-gold-600 dark:text-gold-400 border border-gold-500/30">${lbl.gradYear} ${escapeHtml(g.gradYear)}</span>` : ''}

                <div class="mt-5">
                  ${buildTeamSeeMoreBtn(g.id, 'grad', lbl.seeMore)}
                </div>
              </article>
            `).join('')}
          </div>
        </div>` : ''}
      `;
    }

    function setResearchFilter(filterVal) {
      currentResearchFilter = filterVal;
      renderResearch();
    }

    function renderResearchCard(r, ui) {
      const isActive = r.status === 'active';
      const metaLabel = r.metaType === 'duration' ? ui.duration : ui.location;
      const metaIcon = r.metaType === 'duration' ? 'fa-calendar-alt' : 'fa-map-marker-alt';
      const badgeText = isActive ? ui.activeBadge : ui.completedBadge;

      return `
        <article class="lift-card rounded-3xl overflow-hidden bg-white dark:bg-navy-850 border border-slate-200 dark:border-white/10 shadow-md">
          <div class="px-6 sm:px-8 py-5 bg-gradient-to-r from-navy-900 via-navy-850 to-sapphire-700 text-white border-b border-gold-500/30 flex items-start justify-between gap-4">
            <div class="flex items-start gap-3.5">
              <div class="w-10 h-10 rounded-xl bg-white/10 text-gold-300 border border-gold-400/40 flex items-center justify-center shrink-0 mt-0.5">
                <i class="fas ${r.icon} text-base"></i>
              </div>
              <h3 class="text-base sm:text-lg font-extrabold leading-snug">${r.title}</h3>
            </div>
            <span class="shrink-0 px-3 py-1 rounded-full text-[11px] font-extrabold border ${isActive ? 'bg-gold-400 text-slate-950 border-gold-300' : 'bg-white/15 text-slate-100 border-white/25'}">
              ${badgeText}
            </span>
          </div>

          <div class="p-6 sm:p-8 space-y-5">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div class="flex items-start gap-3 p-4 rounded-2xl bg-pearl dark:bg-navy-900/70 border border-slate-200 dark:border-white/10">
                <i class="fas fa-bullseye text-sapphire-600 dark:text-sapphire-400 mt-1"></i>
                <div>
                  <div class="text-[11px] font-extrabold uppercase tracking-wider text-sapphire-700 dark:text-sapphire-400">${ui.focusArea}</div>
                  <p class="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 mt-0.5">${r.focusArea}</p>
                </div>
              </div>
              <div class="flex items-start gap-3 p-4 rounded-2xl bg-pearl dark:bg-navy-900/70 border border-slate-200 dark:border-white/10">
                <i class="fas ${metaIcon} text-gold-600 dark:text-gold-400 mt-1"></i>
                <div>
                  <div class="text-[11px] font-extrabold uppercase tracking-wider text-gold-600 dark:text-gold-400">${metaLabel}</div>
                  <p class="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 mt-0.5">${r.metaValue}</p>
                </div>
              </div>
            </div>

            <div class="p-4 sm:p-5 rounded-2xl bg-sapphire-600/[0.06] dark:bg-sapphire-500/10 border-s-4 border-gold-500 space-y-1.5">
              <div class="text-xs font-extrabold text-sapphire-700 dark:text-sapphire-400 flex items-center gap-2">
                <i class="fas fa-flask text-gold-500"></i>
                <span>${ui.methodology}</span>
              </div>
              <p class="research-method-p text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">${r.methodology}</p>
            </div>
          </div>
        </article>
      `;
    }

    function renderResearch() {
      const gridEl = document.getElementById('research-grid');
      if (!gridEl) return;
      const filtersEl = document.getElementById('research-filters');
      if (dataLoadState.research === 'loading') {
        if (filtersEl) filtersEl.innerHTML = '';
        gridEl.innerHTML = renderLoadingBox();
        return;
      }
      if (dataLoadState.research === 'error') {
        if (filtersEl) filtersEl.innerHTML = '';
        gridEl.innerHTML = renderErrorRetryBox();
        return;
      }
      const ui = UI_TEXT[currentLang].researchUI;
      const activeList = sortItemsByDateDesc(researchData.filter((r) => r.status === 'active'), (r) => r.metaValue);
      const completedList = sortItemsByDateDesc(researchData.filter((r) => r.status === 'completed'), (r) => r.metaValue);

      const pills = [
        { key: 'all', label: ui.all, count: researchData.length },
        { key: 'active', label: ui.active, count: activeList.length },
        { key: 'completed', label: ui.completed, count: completedList.length },
      ];

      document.getElementById('research-filters').innerHTML = pills.map((pl) => `
        <button onclick="setResearchFilter('${pl.key}')" class="px-5 py-2.5 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 transition ${
          currentResearchFilter === pl.key
            ? 'bg-sapphire-700 text-white border border-gold-400 shadow-md'
            : 'bg-white dark:bg-navy-850 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-white/15 hover:border-sapphire-500'
        }">
          <span>${pl.label}</span>
          <span class="px-2 py-0.5 rounded-full text-[10px] ${currentResearchFilter === pl.key ? 'bg-white/20 text-white' : 'bg-gold-500/15 text-gold-600 dark:text-gold-400'}">${pl.count}</span>
        </button>
      `).join('');

      let sectionsHtml = '';
      if (currentResearchFilter === 'all' || currentResearchFilter === 'active') {
        sectionsHtml += `
          <div class="space-y-6">
            <div class="flex items-center gap-3">
              <span class="px-4 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-widest bg-gold-500/15 text-gold-600 dark:text-gold-400 border border-gold-500/35">${ui.active} (${activeList.length})</span>
              <div class="h-px flex-1 bg-slate-200 dark:bg-white/10"></div>
            </div>
            <div class="grid grid-cols-1 gap-6">
              ${activeList.map((r) => renderResearchCard(r, ui)).join('')}
            </div>
          </div>
        `;
      }
      if (currentResearchFilter === 'all' || currentResearchFilter === 'completed') {
        sectionsHtml += `
          <div class="space-y-6">
            <div class="flex items-center gap-3">
              <span class="px-4 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-widest bg-sapphire-600/15 text-sapphire-700 dark:text-sapphire-400 border border-sapphire-500/30">${ui.completed} (${completedList.length})</span>
              <div class="h-px flex-1 bg-slate-200 dark:bg-white/10"></div>
            </div>
            <div class="grid grid-cols-1 gap-6">
              ${completedList.map((r) => renderResearchCard(r, ui)).join('')}
            </div>
          </div>
        `;
      }
      document.getElementById('research-grid').innerHTML = sectionsHtml;
    }

    function setPubFilter(status) {
      currentPubFilter = status;
      pubsVisibleCount = PUBS_PAGE_SIZE;
      renderPublications();
    }

    function renderPublications() {
      const container = document.getElementById('publications-list');
      if (!container) return;
      const pt = UI_TEXT[currentLang].pubs;
      const searchEl0 = document.getElementById('pub-search');
      if (searchEl0) searchEl0.placeholder = pt.searchPlaceholder;
      if (dataLoadState.publications === 'loading') {
        const fEl = document.getElementById('pub-status-filters');
        if (fEl) fEl.innerHTML = '';
        container.innerHTML = renderLoadingBox();
        return;
      }
      if (dataLoadState.publications === 'error') {
        const fEl = document.getElementById('pub-status-filters');
        if (fEl) fEl.innerHTML = '';
        container.innerHTML = renderErrorRetryBox();
        return;
      }
      const counts = getPublicationCounts();
      const searchEl = document.getElementById('pub-search');
      if (searchEl) searchEl.placeholder = pt.searchPlaceholder;

      const pills = [
        { key: 'All', label: pt.all, count: counts.total },
        { key: 'published', label: pt.published, count: counts.published },
        { key: 'accepted', label: pt.accepted, count: counts.accepted },
        { key: 'under-review', label: pt.review, count: counts.review },
        { key: 'conference', label: pt.conference, count: counts.conference },
      ];

      document.getElementById('pub-status-filters').innerHTML = pills.map((pl) => `
        <button onclick="setPubFilter('${pl.key}')" class="px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-2 transition ${
          currentPubFilter === pl.key
            ? 'bg-sapphire-700 text-white border border-gold-400 shadow'
            : 'bg-pearl dark:bg-navy-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-white/15 hover:border-sapphire-500'
        }">
          <span>${pl.label}</span>
          <span class="px-2 py-0.5 rounded-full text-[10px] ${currentPubFilter === pl.key ? 'bg-white/20 text-white' : 'bg-gold-500/15 text-gold-600 dark:text-gold-400'}">${pl.count}</span>
        </button>
      `).join('');

      function getPubSortScore(p) {
        const dateScore = parseFlexibleDateScore(p.year, p.createdAt);
        if (dateScore > 0) return dateScore;
        if (typeof p.sortOrder === 'number') return p.sortOrder;
        return 0;
      }

      const statusRank = { published: 1, accepted: 2, 'under-review': 3, conference: 4 };
      const q = (searchEl?.value || '').toLowerCase();
      const filtered = publicationsData
        .filter((p) => {
          const matchStatus = currentPubFilter === 'All' || p.status === currentPubFilter;
          const matchQ = !q
            || p.title.toLowerCase().includes(q)
            || (p.journal || '').toLowerCase().includes(q)
            || (p.year || '').toLowerCase().includes(q)
            || (p.doi || '').toLowerCase().includes(q);
          return matchStatus && matchQ;
        })
        .sort((a, b) => {
          const ra = statusRank[a.status] || 99;
          const rb = statusRank[b.status] || 99;
          if (ra !== rb) return ra - rb;
          return getPubSortScore(b) - getPubSortScore(a);
        });

      if (!filtered.length) {
        container.innerHTML = `<div class="text-center py-12 rounded-3xl bg-white dark:bg-navy-850 border border-slate-200 dark:border-white/10 text-sm text-slate-500 dark:text-slate-400">${pt.empty}</div>`;
        return;
      }

      const badges = {
        published: { text: pt.published, icon: 'fa-check-circle', cls: 'bg-gold-500/15 text-gold-600 dark:text-gold-400 border-gold-500/35' },
        accepted: { text: pt.accepted, icon: 'fa-award', cls: 'bg-sapphire-600/15 text-sapphire-700 dark:text-sapphire-400 border-sapphire-500/35' },
        'under-review': { text: pt.review, icon: 'fa-clock', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35' },
        conference: { text: pt.presented, icon: 'fa-users', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35' },
      };

      const visiblePubs = filtered.slice(0, pubsVisibleCount);
      container.innerHTML = visiblePubs.map((p) => {
        const b = badges[p.status] || badges.published;
        const safeCite = (p.citation || p.title).replace(/'/g, "\\'");
        const safeMsg = pt.citeCopied.replace(/'/g, "\\'");
        const safePending = pt.paperPending.replace(/'/g, "\\'");
        const isConf = p.status === 'conference';
        const hasDoi = Boolean(p.doi);

        const titleHtml = hasDoi
          ? `<a href="${p.doi}" target="_blank" rel="noopener noreferrer" class="hover:text-sapphire-700 dark:hover:text-sapphire-400 transition">${p.title}</a>`
          : p.title;

        const doiActionHtml = hasDoi
          ? `
            <a href="${p.doi}" target="_blank" rel="noopener noreferrer" class="px-4 py-2 rounded-full text-xs font-extrabold bg-sapphire-700 text-white hover:bg-sapphire-600 shadow-sm transition inline-flex items-center gap-1.5">
              <i class="fas fa-external-link-alt text-[10px]"></i>
              <span>${pt.readPaper}</span>
            </a>
            <a href="${p.doi}" target="_blank" rel="noopener noreferrer" class="px-4 py-2 rounded-full text-xs font-extrabold bg-sapphire-600/10 text-sapphire-700 dark:text-sapphire-400 border border-sapphire-500/30 hover:bg-sapphire-600 hover:text-white transition inline-flex items-center gap-1.5">
              <i class="fas fa-link text-[10px]"></i>
              <span>${pt.viewDoi}</span>
            </a>
          `
          : `
            <button type="button" onclick="showToast('${safePending}')" class="px-4 py-2 rounded-full text-xs font-extrabold bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/15 hover:border-sapphire-400 transition inline-flex items-center gap-1.5">
              <i class="fas fa-file-alt text-[10px]"></i>
              <span>${pt.readPaper}</span>
            </button>
            <button type="button" onclick="showToast('${safePending}')" class="px-4 py-2 rounded-full text-xs font-extrabold bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-white/20 hover:border-gold-400 transition inline-flex items-center gap-1.5">
              <i class="fas fa-link text-[10px]"></i>
              <span>${pt.doiPending}</span>
            </button>
          `;

        return `
          <article class="lift-card rounded-3xl p-6 sm:p-7 bg-white dark:bg-navy-850 border border-slate-200 dark:border-white/10 border-s-4 border-s-gold-500 shadow-md space-y-3.5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-3 py-1 rounded-full text-[11px] font-extrabold border inline-flex items-center gap-1.5 ${b.cls}">
                <i class="fas ${b.icon} text-[10px]"></i>
                <span>${b.text}</span>
              </span>
              <span class="px-3 py-1 rounded-full text-[11px] font-extrabold bg-sapphire-600/10 text-sapphire-700 dark:text-sapphire-400 inline-flex items-center gap-1.5">
                <i class="fas ${isConf ? 'fa-map-marker-alt' : 'fa-calendar-alt'} text-[10px]"></i>
                <span>${p.year}</span>
              </span>
            </div>

            <h3 class="text-base sm:text-xl font-extrabold text-slate-900 dark:text-white leading-snug">
              ${titleHtml}
            </h3>

            <p class="text-xs sm:text-sm italic font-semibold text-gold-600 dark:text-gold-400 inline-flex items-center gap-2">
              <i class="fas ${isConf ? 'fa-users' : 'fa-book'} not-italic text-sapphire-600 dark:text-sapphire-400 text-xs"></i>
              <span>${p.journal}</span>
            </p>

            <div class="pt-4 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center gap-2.5">
              ${doiActionHtml}
              <button onclick="copyText('${safeCite}', '${safeMsg}')" class="px-4 py-2 rounded-full text-xs font-extrabold bg-gold-500/15 text-gold-600 dark:text-gold-400 border border-gold-500/30 hover:bg-gold-500 hover:text-slate-950 transition inline-flex items-center gap-1.5">
                <i class="fas fa-quote-right text-[10px]"></i>
                <span>${pt.copyCite}</span>
              </button>
            </div>
          </article>
        `;
      }).join('') + renderLoadMoreButton('loadMorePubs', visiblePubs.length, filtered.length);
    }

    function renderNews() {
      const newsGrid = document.getElementById('news-grid');
      if (!newsGrid) return;
      if (dataLoadState.news === 'loading') {
        newsGrid.innerHTML = renderLoadingBox();
        return;
      }
      if (dataLoadState.news === 'error') {
        newsGrid.innerHTML = renderErrorRetryBox();
        return;
      }
      const readMore = UI_TEXT[currentLang].common.readMore;
      const pt = UI_TEXT[currentLang].pubs;
      const sortedNews = sortItemsByDateDesc(newsData, (n) => getLocalizedField(n.date));
      const visibleNews = sortedNews.slice(0, newsVisibleCount);
      newsGrid.innerHTML = visibleNews.map((n, idx) => {
        const cat = escapeHtml(getLocalizedField(n.category) || 'News');
        const date = escapeHtml(getLocalizedField(n.date));
        const author = escapeHtml(getLocalizedField(n.author));
        const readTime = escapeHtml(getLocalizedField(n.readTime));
        const title = escapeHtml(getLocalizedField(n.title));
        const excerpt = escapeHtml(getLocalizedField(n.excerpt));
        const imgUrl = (n.image || '').trim();

        const metaRow = `
          <div class="flex flex-wrap items-center justify-between gap-3">
            <span class="px-3.5 py-1 rounded-full text-xs font-extrabold bg-sapphire-600/15 text-sapphire-700 dark:text-sapphire-400 border border-sapphire-500/25">${cat}</span>
            <div class="flex flex-wrap items-center gap-3.5 text-xs font-bold text-slate-500 dark:text-slate-400">
              ${date ? `<span><i class="fas fa-calendar-alt text-gold-500 me-1"></i>${date}</span>` : ''}
              ${author ? `<span><i class="fas fa-user text-sapphire-500 me-1"></i>${author}</span>` : ''}
              ${readTime ? `<span><i class="fas fa-book text-gold-500 me-1"></i>${readTime}</span>` : ''}
            </div>
          </div>
        `;

        const footerRow = `
          <div class="pt-4 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
            <span class="text-xs font-extrabold text-sapphire-700 dark:text-sapphire-400">${readMore}</span>
            ${n.doi ? `
              <div class="flex flex-wrap items-center gap-2" onclick="event.stopPropagation()">
                <a href="${n.doi}" target="_blank" rel="noopener noreferrer" class="px-4 py-1.5 rounded-full text-xs font-extrabold bg-sapphire-700 text-white hover:bg-sapphire-600 transition inline-flex items-center gap-1.5">
                  <i class="fas fa-external-link-alt text-[10px]"></i>
                  <span>${pt.readPaper}</span>
                </a>
                <a href="${n.doi}" target="_blank" rel="noopener noreferrer" class="px-4 py-1.5 rounded-full text-xs font-extrabold bg-gold-500/15 text-gold-600 dark:text-gold-400 border border-gold-500/35 hover:bg-gold-500 hover:text-slate-950 transition inline-flex items-center gap-1.5">
                  <i class="fas fa-link text-[10px]"></i>
                  <span>${pt.viewDoi}</span>
                </a>
              </div>
            ` : ''}
          </div>
        `;

        if (imgUrl) {
          return `
            <article onclick="openNewsModal('${n.id}')" class="lift-card group cursor-pointer rounded-3xl overflow-hidden bg-white dark:bg-navy-850 border border-slate-200 dark:border-white/10 border-s-4 border-s-gold-500 shadow-lg grid grid-cols-1 md:grid-cols-12">
              <div class="md:col-span-5 relative min-h-[220px] sm:min-h-[260px] bg-navy-950 overflow-hidden">
                <img
                  src="${escapeHtml(imgUrl)}"
                  alt="${title}"
                  loading="${idx < 2 ? 'eager' : 'lazy'}"
                  decoding="async"
                  class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  onerror="this.parentElement.style.display='none'"
                />
                <span class="absolute top-3.5 start-3.5 px-3 py-1 rounded-full text-[11px] font-extrabold bg-navy-950/80 text-gold-300 border border-gold-400/50 backdrop-blur-md">
                  ${cat}
                </span>
              </div>
              <div class="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-4 text-start">
                <div class="space-y-3.5">
                  ${metaRow}
                  <h2 class="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white group-hover:text-sapphire-700 dark:group-hover:text-sapphire-400 transition leading-snug">${title}</h2>
                  <p class="news-excerpt-p text-sm text-slate-600 dark:text-slate-300 leading-relaxed">${excerpt}</p>
                </div>
                ${footerRow}
              </div>
            </article>
          `;
        }

        return `
          <article onclick="openNewsModal('${n.id}')" class="lift-card cursor-pointer rounded-3xl p-7 sm:p-9 bg-white dark:bg-navy-850 border border-slate-200 dark:border-white/10 border-s-4 border-s-gold-500 shadow-md space-y-4">
            ${metaRow}
            <h2 class="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-snug">${title}</h2>
            <p class="news-excerpt-p text-sm text-slate-600 dark:text-slate-300 leading-relaxed">${excerpt}</p>
            ${footerRow}
          </article>
        `;
      }).join('') + renderLoadMoreButton('loadMoreNews', visibleNews.length, sortedNews.length);
    }

    function openNewsModal(id) {
      const n = newsData.find((item) => item.id === id);
      if (!n) return;
      const pt = UI_TEXT[currentLang].pubs;
      const cat = escapeHtml(getLocalizedField(n.category) || 'News');
      const title = escapeHtml(getLocalizedField(n.title));
      const date = escapeHtml(getLocalizedField(n.date));
      const author = escapeHtml(getLocalizedField(n.author));
      const readTime = escapeHtml(getLocalizedField(n.readTime));
      const intro = escapeHtml(getLocalizedField(n.intro) || getLocalizedField(n.excerpt));
      const overview = escapeHtml(getLocalizedField(n.overview));
      const conclusion = escapeHtml(getLocalizedField(n.conclusion));
      const imgUrl = (n.image || '').trim();
      const kf = Array.isArray(n.keyFindings) ? n.keyFindings.map((x) => getLocalizedField(x)).filter(Boolean) : [];
      const meth = Array.isArray(n.methodology) ? n.methodology.map((x) => getLocalizedField(x)).filter(Boolean) : [];
      const sig = Array.isArray(n.significance) ? n.significance.map((x) => getLocalizedField(x)).filter(Boolean) : [];
      const secTitles = currentLang === 'da'
        ? { ov: 'مرور تحقیق', kf: 'یافته‌های کلیدی', me: 'روش تحقیق', si: 'اهمیت و اثرگذاری' }
        : (currentLang === 'ps'
            ? { ov: 'د څېړنې لنډیز', kf: 'کلیدي موندنې', me: 'د څېړنې مېتودولوژي', si: 'اهمیت او اغېز' }
            : { ov: 'Research Overview', kf: 'Key Findings', me: 'Methodology', si: 'Significance and Impact' });

      document.getElementById('news-modal-body').innerHTML = `
        <div class="space-y-5">
          <div class="space-y-2.5 border-b border-slate-200 dark:border-white/10 pb-5">
            <span class="inline-block px-3 py-1 rounded-full text-xs font-extrabold bg-sapphire-600/15 text-sapphire-700 dark:text-sapphire-400">${cat}</span>
            <h3 class="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-snug">${title}</h3>
            <div class="flex flex-wrap items-center gap-4 text-xs font-bold text-slate-500 dark:text-slate-400">
              ${date ? `<span><i class="fas fa-calendar-alt text-gold-500 me-1"></i>${date}</span>` : ''}
              ${author ? `<span><i class="fas fa-user text-sapphire-500 me-1"></i>${author}</span>` : ''}
              ${readTime ? `<span><i class="fas fa-book text-gold-500 me-1"></i>${readTime}</span>` : ''}
            </div>
          </div>

          ${imgUrl ? `
            <div class="rounded-2xl overflow-hidden bg-navy-950 border border-gold-500/35 shadow-lg">
              <img src="${escapeHtml(imgUrl)}" alt="${title}" class="w-full max-h-[55vh] object-cover mx-auto" onerror="this.parentElement.style.display='none'" />
            </div>
          ` : ''}

          ${intro ? `<p class="news-prose text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">${intro}</p>` : ''}

          ${overview ? `
            <div class="space-y-2">
              <h4 class="text-lg font-extrabold text-sapphire-700 dark:text-sapphire-400">${secTitles.ov}</h4>
              <p class="news-prose text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">${overview}</p>
            </div>
          ` : ''}

          ${kf.length ? `
            <div class="rounded-2xl p-5 bg-pearl dark:bg-navy-900 border border-slate-200 dark:border-white/10 space-y-2">
              <h4 class="text-base font-extrabold text-gold-600 dark:text-gold-400">${secTitles.kf}</h4>
              <ul class="space-y-2 text-sm text-slate-600 dark:text-slate-300">
                ${kf.map((f) => `<li class="flex items-start gap-2"><i class="fas fa-check-circle text-gold-500 mt-1 text-xs"></i><span>${escapeHtml(f)}</span></li>`).join('')}
              </ul>
            </div>
          ` : ''}

          ${(meth.length || sig.length) ? `
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              ${meth.length ? `<div class="rounded-2xl p-5 bg-pearl dark:bg-navy-900 border border-slate-200 dark:border-white/10 space-y-2"><h4 class="text-base font-extrabold text-sapphire-700 dark:text-sapphire-400">${secTitles.me}</h4><ul class="space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">${meth.map((m) => `<li>• ${escapeHtml(m)}</li>`).join('')}</ul></div>` : ''}
              ${sig.length ? `<div class="rounded-2xl p-5 bg-pearl dark:bg-navy-900 border border-slate-200 dark:border-white/10 space-y-2"><h4 class="text-base font-extrabold text-sapphire-700 dark:text-sapphire-400">${secTitles.si}</h4><ul class="space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">${sig.map((s) => `<li>• ${escapeHtml(s)}</li>`).join('')}</ul></div>` : ''}
            </div>
          ` : ''}

          ${conclusion ? `<p class="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">${conclusion}</p>` : ''}

          ${n.doi ? `
            <div class="pt-4 border-t border-slate-200 dark:border-white/10 flex flex-wrap gap-3">
              <a href="${n.doi}" target="_blank" rel="noopener noreferrer" class="px-5 py-2.5 rounded-full text-xs font-extrabold bg-sapphire-700 text-white hover:bg-sapphire-600 shadow transition inline-flex items-center gap-2">
                <i class="fas fa-external-link-alt text-[11px]"></i>
                <span>${pt.readPaper}</span>
              </a>
              <a href="${n.doi}" target="_blank" rel="noopener noreferrer" class="px-5 py-2.5 rounded-full text-xs font-extrabold bg-gold-500/15 text-gold-600 dark:text-gold-400 border border-gold-500/35 hover:bg-gold-500 hover:text-slate-950 transition inline-flex items-center gap-2">
                <i class="fas fa-link text-[11px]"></i>
                <span>${pt.viewDoi}</span>
              </a>
            </div>
          ` : ''}
        </div>
      `;
      openModal('news-modal');
    }

    function setGalleryFilter(cat) {
      currentGalleryFilter = cat;
      galleryVisibleCount = GALLERY_PAGE_SIZE;
      renderGallery();
    }

    function renderGallery() {
      const gridEl = document.getElementById('gallery-grid');
      if (!gridEl) return;
      if (dataLoadState.gallery === 'loading') {
        const gfEl = document.getElementById('gallery-filters');
        if (gfEl) gfEl.innerHTML = '';
        gridEl.innerHTML = renderLoadingBox('xl:col-span-2');
        return;
      }
      if (dataLoadState.gallery === 'error') {
        const gfEl = document.getElementById('gallery-filters');
        if (gfEl) gfEl.innerHTML = '';
        gridEl.innerHTML = renderErrorRetryBox('xl:col-span-2');
        return;
      }
      const gf = UI_TEXT[currentLang].galleryFilters;
      const gui = UI_TEXT[currentLang].galleryUI;
      const cats = ['all', 'lab', 'team', 'data'];

      if (!cats.includes(currentGalleryFilter)) currentGalleryFilter = 'all';

      document.getElementById('gallery-filters').innerHTML = cats.map((c) => {
        const cnt = c === 'all' ? galleryData.length : galleryData.filter((g) => g.category === c).length;
        return `
          <button onclick="setGalleryFilter('${c}')" class="px-5 py-2.5 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 transition ${
            currentGalleryFilter === c
              ? 'bg-sapphire-700 text-white border border-gold-400 shadow-md'
              : 'bg-white dark:bg-navy-850 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-white/15 hover:border-sapphire-500'
          }">
            <span>${gf[c]}</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] ${currentGalleryFilter === c ? 'bg-white/20 text-white' : 'bg-gold-500/15 text-gold-600 dark:text-gold-400'}">${cnt}</span>
          </button>
        `;
      }).join('');

      const rawGal = currentGalleryFilter === 'all' ? galleryData : galleryData.filter((g) => g.category === currentGalleryFilter);
      const list = sortItemsByDateDesc(rawGal, (g) => getLocalizedField(g.date));
      if (!list.length) {
        gridEl.innerHTML = `<div class="xl:col-span-2 text-center py-14 px-6 rounded-3xl bg-white dark:bg-navy-850 border border-slate-200 dark:border-white/10 text-sm font-semibold text-slate-500 dark:text-slate-400">${gui.emptyCat}</div>`;
        return;
      }
      const visibleGal = list.slice(0, galleryVisibleCount);
      gridEl.innerHTML = visibleGal.map((g, gIdx) => {
        const title = escapeHtml(getLocalizedField(g.title));
        const desc = escapeHtml(getLocalizedField(g.desc));
        const loc = escapeHtml(getLocalizedField(g.location));
        const dateStr = escapeHtml(getLocalizedField(g.date));
        const catText = escapeHtml(gf[g.category] || g.category);
        const isLocalImg = (g.image || '').startsWith('./');
        const fileName = isLocalImg ? escapeHtml(g.image.replace(/^\.\//, '')) : '';

        return `
          <article onclick="openGalleryModal('${g.id}')" class="lift-card cursor-pointer group rounded-3xl overflow-hidden bg-white dark:bg-navy-850 border border-slate-200 dark:border-white/10 shadow-lg grid grid-cols-1 sm:grid-cols-12">

            <div class="sm:col-span-5 relative min-h-[220px] sm:min-h-[255px] bg-gradient-to-br from-slate-100 via-pearl to-slate-200 dark:from-navy-900 dark:via-navy-850 dark:to-navy-950 border-b sm:border-b-0 sm:border-e border-slate-200 dark:border-white/10 overflow-hidden flex items-center justify-center p-4">

              <div class="w-full h-full rounded-2xl border-2 border-dashed border-gold-500/45 bg-white/60 dark:bg-white/[0.03] flex flex-col items-center justify-center text-center p-4 space-y-2">
                <div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-sapphire-700/15 to-gold-500/20 text-gold-600 dark:text-gold-400 flex items-center justify-center">
                  <i class="fas ${g.icon || 'fa-camera'} text-xl"></i>
                </div>
                <span class="text-xs font-extrabold text-slate-800 dark:text-slate-100">${gui.photoSlot}</span>
                ${fileName ? `<code class="px-2 py-0.5 rounded bg-sapphire-600/10 text-sapphire-700 dark:text-sapphire-400 text-[11px] font-bold">${fileName}</code>` : ''}
              </div>

              ${g.image ? `
                <img
                  src="${g.image}"
                  alt="${title}"
                  loading="${gIdx < 2 ? 'eager' : 'lazy'}"
                  decoding="async"
                  class="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  onerror="this.style.display='none'"
                />
              ` : ''}

              <span class="absolute top-3 start-3 z-10 px-3 py-1 rounded-full text-[10px] font-extrabold bg-navy-900/80 text-gold-300 border border-gold-400/45 backdrop-blur-md">
                ${catText}
              </span>

              <span class="absolute bottom-3 end-3 z-10 w-8 h-8 rounded-full bg-navy-900/75 text-gold-300 border border-gold-400/50 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <i class="fas fa-expand text-xs"></i>
              </span>
            </div>

            <div class="sm:col-span-7 p-6 flex flex-col justify-between space-y-4 text-start">
              <div class="space-y-3.5">

                <div class="gallery-location-pill rounded-2xl px-3.5 py-2.5 flex items-start gap-2.5">
                  <span class="w-8 h-8 rounded-xl bg-gradient-to-br from-sapphire-700 to-sapphire-500 text-gold-300 flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                    <i class="fas fa-map-marker-alt text-xs"></i>
                  </span>
                  <div class="min-w-0">
                    <div class="text-[10px] font-extrabold uppercase tracking-widest text-gold-600 dark:text-gold-400">${gui.locationLabel}</div>
                    <div class="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white leading-snug">${loc}</div>
                  </div>
                </div>

                <div class="space-y-1.5">
                  <div class="text-[10px] font-extrabold uppercase tracking-widest text-sapphire-700 dark:text-sapphire-400">${gui.topicLabel}</div>
                  <h3 class="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white group-hover:text-sapphire-700 dark:group-hover:text-sapphire-400 transition leading-snug">${title}</h3>
                  ${desc ? `<p class="gallery-desc-p text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">${desc}</p>` : ''}
                </div>
              </div>

              <div class="pt-3.5 border-t border-slate-200 dark:border-white/10 flex items-center justify-between gap-2 text-xs font-bold">
                <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold-500/15 text-gold-600 dark:text-gold-400 border border-gold-500/30">
                  <i class="fas fa-calendar-alt text-[10px]"></i>
                  <span>${gui.dateLabel}: ${dateStr}</span>
                </span>
                <span class="text-[11px] font-extrabold text-sapphire-700 dark:text-sapphire-400 inline-flex items-center gap-1">
                  <i class="fas fa-search-plus text-[10px]"></i>
                  <span>${gui.clickZoom}</span>
                </span>
              </div>
            </div>
          </article>
        `;
      }).join('') + renderLoadMoreButton('loadMoreGallery', visibleGal.length, list.length, 'xl:col-span-2');
    }

    function openGalleryModal(id) {
      const g = galleryData.find((item) => item.id === id);
      if (!g) return;
      const gf = UI_TEXT[currentLang].galleryFilters;
      const gui = UI_TEXT[currentLang].galleryUI;
      const title = escapeHtml(getLocalizedField(g.title));
      const desc = escapeHtml(getLocalizedField(g.desc));
      const loc = escapeHtml(getLocalizedField(g.location));
      const catText = escapeHtml(gf[g.category] || g.category);
      const fileName = (g.image || '').startsWith('./') ? escapeHtml(g.image.replace(/^\.\//, '')) : '';

      document.getElementById('cert-modal-body').innerHTML = `
        <div class="space-y-5">
          <div class="space-y-2.5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-3 py-1 rounded-full text-xs font-extrabold bg-sapphire-600/15 text-sapphire-700 dark:text-sapphire-400">${catText}</span>
              <span class="px-3 py-1 rounded-full text-xs font-extrabold bg-gold-500/15 text-gold-600 dark:text-gold-400 inline-flex items-center gap-1.5">
                <i class="fas fa-calendar-alt text-[10px]"></i>
                <span>${escapeHtml(getLocalizedField(g.date))}</span>
              </span>
            </div>
            <h3 class="text-2xl font-extrabold text-slate-900 dark:text-white">${title}</h3>
            <div class="gallery-location-pill rounded-2xl px-4 py-2.5 inline-flex items-center gap-2.5">
              <i class="fas fa-map-marker-alt text-gold-600 dark:text-gold-400"></i>
              <span class="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100">${loc}</span>
            </div>
            ${desc ? `<p class="gallery-desc-p text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">${desc}</p>` : ''}
          </div>
          <div class="gallery-lightbox-frame" dir="ltr">
            <div class="gallery-lightbox-inner">
              <span class="gallery-lb-corner gallery-lb-tl" aria-hidden="true"></span>
              <span class="gallery-lb-corner gallery-lb-tr" aria-hidden="true"></span>
              <span class="gallery-lb-corner gallery-lb-bl" aria-hidden="true"></span>
              <span class="gallery-lb-corner gallery-lb-br" aria-hidden="true"></span>

              <div class="gallery-lb-brand" aria-label="BioHealth Hub">
                <svg viewBox="0 0 110 130" class="w-5 h-6 shrink-0 overflow-visible" xmlns="http://www.w3.org/2000/svg">
                  <defs>
                    <linearGradient id="lbGold" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stop-color="#d4af37"/>
                      <stop offset="50%" stop-color="#fff4bd"/>
                      <stop offset="100%" stop-color="#f5c542"/>
                    </linearGradient>
                    <linearGradient id="lbBlue" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stop-color="#38bdf8"/>
                      <stop offset="100%" stop-color="#1d4ed8"/>
                    </linearGradient>
                  </defs>
                  <path d="M46 118 C14 96, 8 56, 36 16 C35 42, 42 58, 28 84 C36 68, 49 52, 46 34 C53 56, 48 88, 46 118 Z" fill="url(#lbBlue)"/>
                  <path d="M52 38 C78 48, 86 68, 56 84 C38 94, 42 110, 62 120" stroke="url(#lbGold)" stroke-width="8" stroke-linecap="round" fill="none"/>
                  <path d="M84 42 C66 56, 44 66, 68 88 C84 102, 74 116, 54 122" stroke="url(#lbBlue)" stroke-width="7" stroke-linecap="round" fill="none"/>
                  <polyline points="48,30 60,30 65,16 71,39 76,25 81,30 92,30" fill="none" stroke="#f5c542" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                <span class="gallery-lb-brand-txt">BIOHEALTH <span class="text-gold-300">HUB</span></span>
              </div>

              ${g.image ? `
                <img src="${g.image}" alt="${title}" class="gallery-lightbox-img" onerror="this.style.display='none'; this.nextElementSibling.classList.remove('hidden');" />
                <div class="hidden py-16 text-center space-y-2.5">
                  <div class="w-16 h-16 mx-auto rounded-2xl bg-gold-500/15 text-gold-400 flex items-center justify-center"><i class="fas ${g.icon || 'fa-camera'} text-3xl"></i></div>
                  <div class="text-sm font-extrabold text-slate-200">${gui.photoSlot}</div>
                  ${fileName ? `<p class="text-xs text-slate-400"><code class="px-2 py-0.5 rounded bg-white/10 text-gold-300 font-bold">${fileName}</code></p>` : ''}
                </div>
              ` : `
                <div class="py-16 text-center space-y-2.5">
                  <div class="w-16 h-16 mx-auto rounded-2xl bg-gold-500/15 text-gold-400 flex items-center justify-center"><i class="fas ${g.icon || 'fa-camera'} text-3xl"></i></div>
                  <div class="text-sm font-extrabold text-slate-200">${gui.photoSlot}</div>
                </div>
              `}
            </div>
          </div>
        </div>
      `;
      openModal('cert-modal');
    }

    function renderCertificates() {
      const ui = UI_TEXT[currentLang].certsUI;
      const grid = document.getElementById('certs-grid');
      if (!grid) return;

      if (dataLoadState.certificates === 'loading') {
        grid.innerHTML = renderLoadingBox('md:col-span-2 lg:col-span-3');
        return;
      }
      if (dataLoadState.certificates === 'error') {
        grid.innerHTML = renderErrorRetryBox('md:col-span-2 lg:col-span-3');
        return;
      }

      if (!certificatesData.length) {
        grid.innerHTML = `
          <div class="md:col-span-2 lg:col-span-3 max-w-2xl mx-auto w-full rounded-3xl p-10 sm:p-14 bg-white dark:bg-navy-850 border border-gold-500/35 shadow-xl text-center space-y-4">
            <div class="w-16 h-16 mx-auto rounded-2xl bg-gold-500/15 border border-gold-500/40 text-gold-600 dark:text-gold-400 flex items-center justify-center">
              <i class="fas fa-award text-3xl"></i>
            </div>
            <h3 class="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">${ui.emptyTitle}</h3>
            <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">${ui.emptyDesc}</p>
          </div>
        `;
        return;
      }

      const sortedCerts = sortItemsByDateDesc(certificatesData, (c) => c.year);
      const visibleCerts = sortedCerts.slice(0, certsVisibleCount);
      grid.innerHTML = visibleCerts.map((c, idx) => {
        const title = escapeHtml(getLocalizedField(c.title));
        const issuer = escapeHtml(getLocalizedField(c.issuer));
        const yr = escapeHtml(c.year || '');
        const isLocal = (c.image || '').startsWith('./');
        const fileName = isLocal ? escapeHtml(c.image.replace(/^\.\//, '')) : '';
        const slotNum = c.slot || (idx + 1);
        return `
          <article onclick="openCertModal('${c.id}')" class="lift-card cursor-pointer rounded-3xl overflow-hidden bg-white dark:bg-navy-850 border border-slate-200 dark:border-white/10 shadow-md flex flex-col group">
            <div class="relative aspect-[4/3] w-full bg-gradient-to-br from-slate-100 via-pearl to-slate-200 dark:from-navy-900 dark:via-navy-850 dark:to-navy-950 border-b border-slate-200 dark:border-white/10 flex items-center justify-center overflow-hidden p-4">
              <div class="flex flex-col items-center justify-center text-center px-4 py-5 rounded-2xl border-2 border-dashed border-gold-500/45 bg-white/60 dark:bg-white/[0.03] w-full h-full">
                <div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-sapphire-700/15 to-gold-500/20 text-gold-600 dark:text-gold-400 flex items-center justify-center mb-2.5">
                  <i class="fas fa-award text-2xl"></i>
                </div>
                <span class="text-xs font-extrabold text-slate-800 dark:text-slate-100">${ui.slotLabel} ${slotNum}</span>
                ${fileName ? `<span class="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-1">${ui.hint} <code class="px-1.5 py-0.5 rounded bg-sapphire-600/10 text-sapphire-700 dark:text-sapphire-400 font-bold">${fileName}</code></span>` : ''}
              </div>

              ${c.image ? `
                <img
                  src="${c.image}"
                  alt="${title}"
                  loading="${idx < 3 ? 'eager' : 'lazy'}"
                  decoding="async"
                  class="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  onerror="this.style.display='none'"
                />
              ` : ''}

              <span class="absolute top-3 end-3 w-8 h-8 rounded-full bg-navy-900/70 text-gold-300 border border-gold-400/50 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                <i class="fas fa-expand text-xs"></i>
              </span>
            </div>

            <div class="p-5 flex-1 flex flex-col justify-between space-y-3">
              <div>
                <h3 class="text-base font-extrabold text-slate-900 dark:text-white group-hover:text-sapphire-700 dark:group-hover:text-sapphire-400 transition">${title}</h3>
                <p class="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1">${issuer}</p>
              </div>
              <div class="pt-3 border-t border-slate-200 dark:border-white/10 flex items-center justify-between text-[11px] font-bold">
                <span class="px-2.5 py-0.5 rounded-full bg-gold-500/15 text-gold-600 dark:text-gold-400">${yr}</span>
                <span class="text-sapphire-700 dark:text-sapphire-400 inline-flex items-center gap-1">
                  <i class="fas fa-search-plus text-[10px]"></i>
                  <span>${ui.clickZoom}</span>
                </span>
              </div>
            </div>
          </article>
        `;
      }).join('') + renderLoadMoreButton('loadMoreCerts', visibleCerts.length, sortedCerts.length, 'md:col-span-2 lg:col-span-3');
    }

    function openCertModal(id) {
      const c = certificatesData.find((item) => item.id === id);
      if (!c) return;
      const ui = UI_TEXT[currentLang].certsUI;
      const title = escapeHtml(getLocalizedField(c.title));
      const issuer = escapeHtml(getLocalizedField(c.issuer));
      const yr = escapeHtml(c.year || '');
      const isLocal = (c.image || '').startsWith('./');
      const fileName = isLocal ? escapeHtml(c.image.replace(/^\.\//, '')) : '';

      document.getElementById('cert-modal-body').innerHTML = `
        <div class="space-y-5">
          <div>
            <span class="inline-block px-3 py-1 rounded-full text-xs font-extrabold bg-gold-500/15 text-gold-600 dark:text-gold-400">${yr}</span>
            <h3 class="text-2xl font-extrabold text-slate-900 dark:text-white mt-2">${title}</h3>
            <p class="text-xs sm:text-sm font-semibold text-sapphire-700 dark:text-sapphire-400 mt-0.5">${issuer}</p>
          </div>
          <div class="relative min-h-[280px] sm:min-h-[360px] rounded-2xl overflow-hidden bg-pearl dark:bg-navy-900 border border-slate-200 dark:border-white/10 flex items-center justify-center p-6">
            <div class="text-center space-y-2.5">
              <div class="w-16 h-16 mx-auto rounded-2xl bg-gold-500/15 text-gold-600 dark:text-gold-400 flex items-center justify-center">
                <i class="fas fa-award text-3xl"></i>
              </div>
              <div class="text-sm font-extrabold text-slate-800 dark:text-slate-100">${ui.slotLabel}${c.slot ? ' ' + c.slot : ''}</div>
              ${fileName ? `<p class="text-xs text-slate-500 dark:text-slate-400">${ui.hint} <code class="px-2 py-0.5 rounded bg-sapphire-600/10 text-sapphire-700 dark:text-sapphire-400 font-bold">${fileName}</code></p>` : ''}
            </div>
            ${c.image ? `
              <img
                src="${c.image}"
                alt="${title}"
                class="absolute inset-0 w-full h-full object-contain bg-navy-950/90 p-2"
                onerror="this.style.display='none'"
              />
            ` : ''}
          </div>
        </div>
      `;
      openModal('cert-modal');
    }

    function renderOpportunities() {
      if (!document.getElementById('opportunities-content')) return;
      const opp = UI_TEXT[currentLang].opp;
      document.getElementById('opportunities-content').innerHTML = `
        <div class="text-center max-w-2xl mx-auto">
          <h2 class="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">${opp.heading}</h2>
          <p class="text-sm text-slate-600 dark:text-slate-400 mt-2">${opp.sub}</p>
        </div>

        <div class="rounded-3xl p-8 sm:p-10 bg-gradient-to-br from-navy-900 via-navy-850 to-sapphire-700 text-white border border-gold-500/35 shadow-2xl space-y-8">
          <div class="text-center">
            <h3 class="text-2xl sm:text-3xl font-extrabold">${opp.benefitsHeading}</h3>
            <p class="text-xs sm:text-sm text-slate-200 mt-1.5">${opp.benefitsSub}</p>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            ${opp.benefits.map((b) => `
              <div class="rounded-2xl p-6 bg-white/10 backdrop-blur-md border border-white/15 text-center space-y-3">
                <div class="w-12 h-12 mx-auto rounded-xl bg-gold-400/20 text-gold-300 flex items-center justify-center">
                  <i class="fas ${b.icon} text-xl"></i>
                </div>
                <h4 class="text-base font-extrabold">${b.title}</h4>
                <p class="text-xs text-slate-200 leading-relaxed">${b.desc}</p>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="space-y-8">
          <div class="text-center">
            <h3 class="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">${opp.processHeading}</h3>
            <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5">${opp.processSub}</p>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            ${opp.steps.map((st) => `
              <div class="lift-card rounded-3xl p-6 bg-white dark:bg-navy-850 border border-slate-200 dark:border-white/10 shadow-md text-center space-y-3">
                <div class="w-12 h-12 mx-auto rounded-full bg-gradient-to-br from-gold-500 to-gold-400 text-slate-950 font-extrabold text-lg flex items-center justify-center shadow">
                  ${st.num}
                </div>
                <h4 class="text-base font-extrabold text-slate-900 dark:text-white">${st.title}</h4>
                <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">${st.desc}</p>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="rounded-3xl p-8 bg-white dark:bg-navy-850 border border-gold-500/40 shadow-lg text-center max-w-2xl mx-auto space-y-4">
          <h3 class="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">${opp.applyTitle}</h3>
          <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300">${opp.applyDesc}</p>
          <div class="pt-1 flex justify-center">
            <a href="mailto:${siteSettings.opp_email || 'sodes.amin123@gmail.com'}" title="${siteSettings.opp_email || 'sodes.amin123@gmail.com'}" aria-label="Apply via Email" class="w-12 h-12 rounded-full inline-flex items-center justify-center bg-gradient-to-br from-sapphire-700 to-sapphire-500 text-gold-300 border border-gold-400/60 hover:scale-110 transition shadow-lg">
              <i class="fas fa-envelope text-lg"></i>
            </a>
          </div>
        </div>
      `;
    }

    function onLearnSearchInput() {
      const inp = document.getElementById('learn-search');
      const clr = document.getElementById('learn-search-clear');
      if (clr && inp) clr.classList.toggle('hidden', !inp.value.trim());
      learnVisibleCount = LEARN_PAGE_SIZE;
      renderGuidePlaceholder();
    }

    function clearLearnSearch() {
      const inp = document.getElementById('learn-search');
      const clr = document.getElementById('learn-search-clear');
      if (inp) { inp.value = ''; inp.focus(); }
      if (clr) clr.classList.add('hidden');
      renderGuidePlaceholder();
    }

    function getAllTextForSearch(val) {
      const p = parseI18nField(val);
      if (!p) return '';
      if (typeof p === 'string') return p;
      return `${p.en || ''} ${p.da || ''} ${p.ps || ''}`;
    }

    function renderGuidePlaceholder() {
      const ui = UI_TEXT[currentLang].learnUI;
      const container = document.getElementById('guide-placeholder');
      if (!container) return;

      const searchEl = document.getElementById('learn-search');
      if (searchEl && ui.searchPlaceholder) searchEl.placeholder = ui.searchPlaceholder;
      const clr = document.getElementById('learn-search-clear');
      const rawQ = (searchEl ? searchEl.value : '').trim();
      if (clr) clr.classList.toggle('hidden', !rawQ);

      if (dataLoadState.learn === 'loading') {
        container.innerHTML = renderLoadingBox();
        return;
      }
      if (dataLoadState.learn === 'error') {
        container.innerHTML = renderErrorRetryBox();
        return;
      }

      if (!learnData.length) {
        container.innerHTML = `
          <div class="max-w-3xl mx-auto rounded-3xl p-10 sm:p-14 bg-white dark:bg-navy-850 border border-gold-500/35 shadow-xl text-center space-y-5">
            <div class="w-16 h-16 mx-auto rounded-full bg-gold-500/15 border border-gold-500/45 text-gold-600 dark:text-gold-400 flex items-center justify-center">
              <i class="fas fa-book-open text-2xl"></i>
            </div>
            <h2 class="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">${ui.emptyTitle}</h2>
            <p class="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl mx-auto">${ui.emptyDesc}</p>
          </div>
        `;
        return;
      }

      const sortedLearn = sortItemsByDateDesc(learnData, (it) => getLocalizedField(it.date));
      assignLearnInitialViews(sortedLearn);

      const hotCount = sortedLearn.filter(isLearnItemHot).length;
      const basePool = currentLearnFilter === 'hot' ? sortedLearn.filter(isLearnItemHot) : sortedLearn;

      const q = rawQ.toLowerCase();
      const filteredLearn = !q ? basePool : basePool.filter((item) => {
        const haystack = [
          getAllTextForSearch(item.tag),
          getAllTextForSearch(item.title),
          getAllTextForSearch(item.content || item.summary),
          getAllTextForSearch(item.author),
          getAllTextForSearch(item.date),
        ].join(' ').toLowerCase();
        return haystack.includes(q);
      });

      const hotTabsBar = `
        <div class="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onclick="setLearnFilter('all')"
            class="px-5 py-2.5 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 transition ${
              currentLearnFilter === 'all'
                ? 'bg-sapphire-700 text-white border border-gold-400 shadow-md'
                : 'bg-white dark:bg-navy-850 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-white/15 hover:border-gold-400'
            }"
          >
            <i class="fas fa-layer-group text-[11px]"></i>
            <span>${ui.allTab || 'All Articles'}</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] ${currentLearnFilter === 'all' ? 'bg-white/20 text-white' : 'bg-gold-500/15 text-gold-600 dark:text-gold-400'}">${sortedLearn.length}</span>
          </button>

          <button
            type="button"
            onclick="setLearnFilter('hot')"
            class="learn-hot-tab-btn px-5 py-2.5 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 transition ${
              currentLearnFilter === 'hot' ? 'is-active' : ''
            }"
          >
            <i class="fas fa-fire text-xs"></i>
            <span>${ui.hotTab || 'HOT'}</span>
            <span class="learn-hot-count px-2 py-0.5 rounded-full text-[10px]">${hotCount}</span>
          </button>
        </div>
      `;

      const headerBar = `
        <div class="rounded-3xl p-5 sm:p-6 bg-gradient-to-r from-navy-900 via-navy-850 to-sapphire-700 text-white border border-gold-500/40 shadow-xl flex flex-wrap items-center justify-between gap-4">
          <div class="flex items-center gap-3.5">
            <div class="w-12 h-12 rounded-2xl ${currentLearnFilter === 'hot' ? 'bg-gradient-to-br from-orange-500 to-rose-600 text-white' : 'bg-gradient-to-br from-gold-400 to-gold-500 text-slate-950'} flex items-center justify-center shadow-lg shrink-0">
              <i class="fas ${currentLearnFilter === 'hot' ? 'fa-fire' : 'fa-book-open'} text-lg"></i>
            </div>
            <div class="text-start">
              <div class="text-[11px] font-extrabold uppercase tracking-[0.18em] text-gold-300">${currentLearnFilter === 'hot' ? 'HOT TOPICS' : ui.kicker}</div>
              <div class="text-base sm:text-lg font-extrabold text-white">${currentLearnFilter === 'hot' ? (ui.hotTab || 'HOT') : UI_TEXT[currentLang].banners.guide.title}</div>
            </div>
          </div>
          <span class="px-4 py-1.5 rounded-full text-xs font-extrabold bg-white/10 text-gold-300 border border-gold-400/40 backdrop-blur-sm">
            ${filteredLearn.length}${(q || currentLearnFilter === 'hot') ? ' / ' + learnData.length : ''} ${ui.totalLabel}
          </span>
        </div>
      `;

      if (!filteredLearn.length) {
        const isHotEmpty = currentLearnFilter === 'hot' && !q;
        container.innerHTML = `
          <div class="space-y-6">
            ${hotTabsBar}
            ${headerBar}
            <div class="rounded-3xl p-10 sm:p-14 bg-white dark:bg-navy-850 border border-gold-500/35 shadow-xl text-center space-y-4">
              <div class="w-14 h-14 mx-auto rounded-2xl ${isHotEmpty ? 'bg-orange-500/15 text-orange-500' : 'bg-sapphire-600/15 text-sapphire-700 dark:text-sapphire-400'} flex items-center justify-center">
                <i class="fas ${isHotEmpty ? 'fa-fire' : 'fa-search'} text-2xl"></i>
              </div>
              <h3 class="text-xl font-extrabold text-slate-900 dark:text-white">${isHotEmpty ? (ui.noHotTitle || 'No HOT Articles Yet') : ui.noMatchTitle}</h3>
              <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">${isHotEmpty ? (ui.noHotDesc || '') : ui.noMatchDesc}</p>
              <button type="button" onclick="${isHotEmpty ? "setLearnFilter('all')" : 'clearLearnSearch()'}" class="px-5 py-2.5 rounded-full text-xs font-extrabold bg-sapphire-700 text-white hover:bg-gold-500 hover:text-slate-950 transition shadow">
                ${isHotEmpty ? (ui.allTab || 'All Articles') : ui.clearSearch}
              </button>
            </div>
          </div>
        `;
        return;
      }

      const visibleLearn = filteredLearn.slice(0, learnVisibleCount);
      container.innerHTML = `
        <div class="space-y-8">
          ${hotTabsBar}
          ${headerBar}
          <div class="space-y-10">
            ${visibleLearn.map((item, idx) => {
              const tag = escapeHtml(getLocalizedField(item.tag) || 'Learn');
              const title = escapeHtml(getLocalizedField(item.title));
              const rawContent = getLocalizedField(item.content) || getLocalizedField(item.summary);
              const paragraphs = rawContent
                .split(/\n\s*\n+/)
                .map((p) => p.trim())
                .filter(Boolean)
                .map((p) => escapeHtml(p).replace(/\n/g, '<br />'));
              const dateVal = escapeHtml(getLocalizedField(item.date));
              const authorVal = escapeHtml(getLocalizedField(item.author));
              const imgSrc = item.image || item.fallbackImg || '';
              const fbSrc = item.fallbackImg || 'https://picsum.photos/id/15/1200/700';
              const isHot = isLearnItemHot(item);
              const viewsNum = typeof item.displayViews === 'number' ? item.displayViews : 0;

              return `
                <article id="learn-article-${item.id}" class="learn-card-shell bg-white dark:bg-navy-850 border border-slate-200 dark:border-gold-500/25 shadow-xl">

                  <div class="learn-photo-frame relative h-64 sm:h-80 md:h-[420px] w-full bg-navy-950 group" style="background: ${item.fallbackGrad || 'linear-gradient(135deg,#0b172a,#1e40af)'};">
                    <img
                      src="${imgSrc}"
                      data-fallback="${fbSrc}"
                      alt="${title}"
                      loading="${idx === 0 ? 'eager' : 'lazy'}"
                      fetchpriority="${idx === 0 ? 'high' : 'low'}"
                      decoding="async"
                      class="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
                      onerror="if(!this.dataset.fb && this.dataset.fallback){this.dataset.fb='1';this.src=this.dataset.fallback;}else{this.style.display='none';}"
                    />

                    <div class="learn-photo-bottom-shadow"></div>

                    <div class="absolute top-4 start-4 z-10 flex flex-wrap items-center gap-2">
                      <span class="px-3.5 py-1.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-gradient-to-r from-gold-400 to-gold-500 text-slate-950 shadow-lg">
                        ${tag}
                      </span>
                      <span class="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-navy-950/70 text-white/90 border border-white/20 backdrop-blur-md">
                        #${String(idx + 1).padStart(2, '0')}
                      </span>
                      ${isHot ? `
                        <span class="learn-hot-card-badge px-3 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 shadow-lg">
                          <i class="fas fa-fire text-[10px]"></i>
                          <span>${ui.hotBadge || 'HOT'}</span>
                        </span>
                      ` : ''}
                    </div>

                    <button
                      type="button"
                      onclick="openLearnPhotoModal('${item.id}')"
                      title="${ui.zoomPhoto}"
                      aria-label="${ui.zoomPhoto}"
                      class="absolute top-4 end-4 z-10 w-9 h-9 rounded-full bg-navy-950/70 text-gold-300 border border-gold-400/50 backdrop-blur-md hover:bg-gold-500 hover:text-slate-950 transition flex items-center justify-center"
                    >
                      <i class="fas fa-expand text-xs"></i>
                    </button>
                  </div>

                  <div class="p-6 sm:p-9 lg:p-11 space-y-6 text-start">

                    <div class="space-y-3">
                      <h2 class="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-snug">
                        ${title}
                      </h2>
                      <div class="flex items-center gap-2">
                        <span class="h-1 w-14 rounded-full bg-gradient-to-r from-gold-500 to-gold-300"></span>
                        <span class="h-1 w-6 rounded-full bg-sapphire-500"></span>
                      </div>
                    </div>

                    <div data-learn-view-id="${escapeHtml(item.id)}" class="learn-prose space-y-4 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-8">
                      ${paragraphs.map((p) => `<p>${p}</p>`).join('')}
                    </div>

                    <div class="pt-5 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5">
                      <span class="learn-views-pill inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[11px] font-extrabold" title="${ui.viewsLabel || 'Views'}">
                        <i class="fas fa-eye text-xs"></i>
                        <span id="learn-views-num-${escapeHtml(item.id)}" class="tabular-nums">${viewsNum}</span>
                      </span>

                      <div class="inline-flex flex-wrap items-center gap-3 px-3.5 py-1.5 rounded-full bg-pearl dark:bg-navy-900 border border-slate-200 dark:border-gold-500/25 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        ${item.date ? `
                          <span class="inline-flex items-center gap-1.5">
                            <i class="fas fa-calendar-alt text-gold-500 text-[10px]"></i>
                            <span>${dateVal}</span>
                          </span>
                        ` : ''}
                        ${(item.date && item.author) ? '<span class="text-slate-300 dark:text-white/20">•</span>' : ''}
                        ${item.author ? `
                          <span class="inline-flex items-center gap-1.5">
                            <i class="fas fa-pen-nib text-sapphire-600 dark:text-sapphire-400 text-[10px]"></i>
                            <span>${authorVal}</span>
                          </span>
                        ` : ''}
                      </div>
                    </div>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
          ${renderLoadMoreButton('loadMoreLearn', visibleLearn.length, filteredLearn.length)}
        </div>
      `;
      setupLearnViewObserver();
    }

    function openLearnPhotoModal(id) {
      const item = learnData.find((g) => g.id === id);
      if (!item) return;
      const title = escapeHtml(getLocalizedField(item.title));
      const tag = escapeHtml(getLocalizedField(item.tag) || 'Learn');
      const imgSrc = item.image || item.fallbackImg || '';
      const fbSrc = item.fallbackImg || 'https://picsum.photos/id/15/1200/700';

      document.getElementById('cert-modal-body').innerHTML = `
        <div class="space-y-4">
          <div class="space-y-1.5">
            <span class="inline-block px-3 py-1 rounded-full text-xs font-extrabold bg-gold-500/15 text-gold-600 dark:text-gold-400">${tag}</span>
            <h3 class="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">${title}</h3>
            <div class="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-500 dark:text-slate-400">
              ${item.date ? `<span><i class="fas fa-calendar-alt text-gold-500 me-1"></i>${escapeHtml(getLocalizedField(item.date))}</span>` : ''}
              ${item.author ? `<span><i class="fas fa-pen-nib text-sapphire-500 me-1"></i>${escapeHtml(getLocalizedField(item.author))}</span>` : ''}
            </div>
          </div>
          <div class="rounded-2xl overflow-hidden bg-navy-950 border border-slate-200 dark:border-white/10">
            <img src="${imgSrc}" data-fallback="${fbSrc}" alt="${title}" class="w-full max-h-[68vh] object-contain mx-auto" onerror="if(!this.dataset.fb && this.dataset.fallback){this.dataset.fb='1';this.src=this.dataset.fallback;}" />
          </div>
        </div>
      `;
      openModal('cert-modal');
    }

    function renderFooter() {
      const c = UI_TEXT[currentLang].common;
      const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
      setTxt('footer-org', c.footerOrg);
      setTxt('footer-desc', c.footerDesc);
      setTxt('footer-links-title', c.footerLinks);
      setTxt('footer-contact-title', c.footerContact);
      setTxt('footer-address', c.footerAddr);
      setTxt('footer-copy', c.footerCopy);

      const fMail = siteSettings.footer_email || 'sodes.amin123@gmail.com';
      const fOrcid = siteSettings.footer_orcid || '';
      const fLinkedin = siteSettings.footer_linkedin || '';
      const fScholar = siteSettings.footer_scholar || '';
      const fIconsEl = document.getElementById('footer-contact-icons');
      if (fIconsEl) fIconsEl.innerHTML = `
        ${fMail ? `<a href="mailto:${fMail}" title="${fMail}" aria-label="Email" class="w-10 h-10 rounded-full inline-flex items-center justify-center bg-white/10 text-sapphire-400 border border-sapphire-400/35 hover:bg-sapphire-600 hover:text-white transition hover:scale-110"><i class="fas fa-envelope text-sm"></i></a>` : ''}
        ${fOrcid ? `<a href="${fOrcid}" target="_blank" rel="noopener noreferrer" title="ORCID" aria-label="ORCID" class="w-10 h-10 rounded-full inline-flex items-center justify-center bg-white/10 text-gold-400 border border-gold-400/35 hover:bg-gold-500 hover:text-slate-950 transition hover:scale-110"><i class="fab fa-orcid text-base"></i></a>` : ''}
        ${fLinkedin ? `<a href="${fLinkedin}" target="_blank" rel="noopener noreferrer" title="LinkedIn" aria-label="LinkedIn" class="w-10 h-10 rounded-full inline-flex items-center justify-center bg-white/10 text-sapphire-400 border border-sapphire-400/35 hover:bg-sapphire-600 hover:text-white transition hover:scale-110"><i class="fab fa-linkedin-in text-sm"></i></a>` : ''}
        ${fScholar ? `<a href="${fScholar}" target="_blank" rel="noopener noreferrer" title="Google Scholar" aria-label="Google Scholar" class="w-10 h-10 rounded-full inline-flex items-center justify-center bg-white/10 text-gold-400 border border-gold-400/35 hover:bg-gold-500 hover:text-slate-950 transition hover:scale-110"><i class="fas fa-graduation-cap text-sm"></i></a>` : ''}
      `;
    }

    function renderAll() {
      renderNavigation();
      renderBanners();
      renderHome();
      renderAboutOrgChart();
      renderResearch();
      renderPublications();
      renderTeam();
      renderNews();
      renderGallery();
      renderCertificates();
      renderOpportunities();
      renderGuidePlaceholder();
      renderFooter();
    }

    let toastTimer = null;
    function showToast(msg) {
      const el = document.getElementById('toast');
      document.getElementById('toast-message').textContent = msg || UI_TEXT[currentLang].common.copiedToast;
      el.classList.remove('translate-y-24', 'opacity-0', 'pointer-events-none');
      el.classList.add('translate-y-0', 'opacity-100');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        el.classList.add('translate-y-24', 'opacity-0', 'pointer-events-none');
        el.classList.remove('translate-y-0', 'opacity-100');
      }, 3000);
    }

    function copyText(text, customMsg) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast(customMsg || UI_TEXT[currentLang].common.copiedToast);
      } catch (err) {
        showToast(UI_TEXT[currentLang].common.copiedToast);
      }
    }

    function ensureTeamChartFxStyles() {
      if (document.getElementById('bhh-team-chart-fx-v8')) return;
      ['bhh-team-chart-fx-v6', 'bhh-team-chart-fx-v7'].forEach((oldId) => {
        const prev = document.getElementById(oldId);
        if (prev) prev.remove();
      });
      const st = document.createElement('style');
      st.id = 'bhh-team-chart-fx-v8';
      st.textContent = `/* ==========================================================================
   15. V5 TEAM COMPACT LUXURY CARDS, ACADEMIC ADVISOR, PROMINENT ASSISTANTS
       & ULTRA-SLEEK ANIMATED PROFILE CHART MODAL
   ========================================================================== */

/* --- 15A) Academic Advisor Badge & Portrait Frame --- */
.advisor-steady-glow {
  border-color: rgba(20, 184, 166, 0.78) !important;
  background: linear-gradient(135deg, rgba(20, 184, 166, 0.16), rgba(37, 99, 235, 0.12));
  box-shadow: 0 0 14px rgba(20, 184, 166, 0.35), 0 0 26px rgba(56, 189, 248, 0.22);
}
.advisor-portrait-frame {
  position: relative;
  border-radius: 1.15rem;
  padding: 3.5px;
  background: linear-gradient(135deg, #0d9488 0%, #38bdf8 45%, #fde08d 80%, #14b8a6 100%);
  background-size: 220% 220%;
  box-shadow:
    0 20px 38px -14px rgba(15, 23, 42, 0.42),
    0 0 18px rgba(20, 184, 166, 0.32);
  animation: rectGentleFloat 5.6s ease-in-out infinite, rectBorderFlow 5s ease infinite;
}

/* --- 15B) Prominent Prestige Styling for Research Assistants --- */
.assistant-section-pill {
  border-color: rgba(245, 197, 66, 0.85) !important;
  background: linear-gradient(135deg, rgba(29, 78, 216, 0.16), rgba(245, 197, 66, 0.22));
  color: #1e3a8a;
  box-shadow: 0 0 16px rgba(245, 197, 66, 0.40), 0 0 28px rgba(56, 189, 248, 0.22);
}
html.dark .assistant-section-pill {
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.18), rgba(245, 197, 66, 0.20));
  color: #fde08d;
  box-shadow: 0 0 18px rgba(245, 197, 66, 0.45), 0 0 30px rgba(56, 189, 248, 0.25);
}
.team-card-assistant {
  position: relative;
  border: 1.5px solid rgba(212, 175, 55, 0.58) !important;
  box-shadow:
    0 18px 38px -14px rgba(15, 23, 42, 0.22),
    0 0 22px -6px rgba(245, 197, 66, 0.26) !important;
}
html.dark .team-card-assistant {
  border-color: rgba(245, 197, 66, 0.55) !important;
  box-shadow:
    0 20px 44px -14px rgba(0, 0, 0, 0.85),
    0 0 26px -6px rgba(245, 197, 66, 0.28) !important;
}
.team-card-assistant::before {
  content: '';
  position: absolute;
  top: 0;
  left: 16%;
  right: 16%;
  height: 3px;
  border-radius: 9999px;
  background: linear-gradient(90deg, transparent, #f5c542, #38bdf8, #f5c542, transparent);
}

/* --- 15C) Sleek Compact "See More" Arrow Button on Team Cards --- */
.team-seemore-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.5rem 1.25rem;
  border-radius: 9999px;
  font-size: 0.74rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.28s ease, filter 0.28s ease;
}
.team-seemore-arrow {
  width: 20px;
  height: 20px;
  border-radius: 9999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.20);
  transition: transform 0.32s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.team-compact-card:hover .team-seemore-arrow,
.team-seemore-btn:hover .team-seemore-arrow {
  transform: translateY(2.5px) scale(1.08);
}
.team-seemore-btn:hover {
  transform: translateY(-2px) scale(1.03);
}
.team-seemore-gold {
  background: linear-gradient(135deg, #b48318 0%, #f5c542 52%, #fde08d 100%);
  color: #0b111d !important;
  border: 1px solid rgba(255, 244, 189, 0.8);
  box-shadow: 0 8px 20px -6px rgba(212, 175, 55, 0.62);
}
.team-seemore-gold .team-seemore-arrow {
  background: rgba(11, 17, 29, 0.14);
}

/* --- Compact Ornate Animated Jewel Pill for Academic Advisor & Research Assistants --- */
@keyframes bhhJewelRimFlow {
  0%   { background-position: 0% 50%; }
  50%  { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
}
@keyframes bhhJewelSheenSweep {
  0%, 56%  { transform: translateX(-160%) skewX(-24deg); opacity: 0; }
  68%      { opacity: 0.85; }
  88%, 100%{ transform: translateX(270%) skewX(-24deg); opacity: 0; }
}
@keyframes bhhMiniArrowBob {
  0%, 100% { transform: translateY(-1.2px); }
  50%      { transform: translateY(2.2px); }
}
@keyframes bhhSparkDiamondPulse {
  0%, 100% { transform: rotate(45deg) scale(0.85); opacity: 0.72; }
  50%      { transform: rotate(225deg) scale(1.22); opacity: 1; }
}
@keyframes bhhAssistantAuraPulse {
  0%, 100% {
    box-shadow:
      0 6px 18px -6px rgba(29, 78, 216, 0.55),
      0 0 12px -2px rgba(245, 197, 66, 0.38);
  }
  50% {
    box-shadow:
      0 8px 22px -5px rgba(56, 189, 248, 0.62),
      0 0 18px -1px rgba(253, 224, 141, 0.62);
  }
}
@keyframes bhhAdvisorAuraPulse {
  0%, 100% {
    box-shadow:
      0 6px 18px -6px rgba(13, 148, 136, 0.52),
      0 0 12px -2px rgba(94, 234, 212, 0.34);
  }
  50% {
    box-shadow:
      0 8px 22px -5px rgba(14, 165, 233, 0.58),
      0 0 18px -1px rgba(253, 224, 141, 0.52);
  }
}

.team-seemore-ornate {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 1.8px;
  border-radius: 9999px;
  background-size: 260% 260%;
  overflow: visible;
  cursor: pointer;
  transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), filter 0.3s ease;
}
.team-seemore-ornate:hover {
  transform: translateY(-2.5px) scale(1.06);
  filter: brightness(1.08);
}
.team-seemore-ornate:active {
  transform: translateY(0px) scale(0.97);
}
.team-seemore-ornate-inner {
  position: relative;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.42rem;
  padding: 0.34rem 0.78rem 0.34rem 0.74rem;
  border-radius: 9999px;
  font-size: 0.68rem;
  font-weight: 800;
  letter-spacing: 0.055em;
  line-height: 1.1;
  white-space: nowrap;
}
.team-seemore-ornate-inner::after {
  content: '';
  position: absolute;
  top: -20%;
  bottom: -20%;
  left: 0;
  width: 44%;
  pointer-events: none;
  background: linear-gradient(90deg, transparent 0%, rgba(255, 250, 224, 0.52) 50%, transparent 100%);
  animation: bhhJewelSheenSweep 3.8s ease-in-out infinite;
}
.team-seemore-spark {
  width: 5.5px;
  height: 5.5px;
  border-radius: 1.2px;
  transform: rotate(45deg);
  flex-shrink: 0;
  animation: bhhSparkDiamondPulse 2.8s ease-in-out infinite;
}
.team-seemore-ornate .team-seemore-arrow {
  width: 17px;
  height: 17px;
  border-radius: 9999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.team-seemore-ornate .team-seemore-arrow i {
  font-size: 9px;
  animation: bhhMiniArrowBob 1.75s ease-in-out infinite;
}

/* Academic Advisor Jewel Pill (Teal + Sky + Gold Rim) */
.team-seemore-teal {
  background: linear-gradient(125deg, #0d9488 0%, #5eead4 28%, #f5c542 52%, #38bdf8 78%, #0f766e 100%);
  animation: bhhJewelRimFlow 4.2s ease infinite, bhhAdvisorAuraPulse 3s ease-in-out infinite;
}
.team-seemore-teal .team-seemore-ornate-inner {
  background: linear-gradient(135deg, #07262a 0%, #0b3c49 52%, #072030 100%);
  color: #e6fffb !important;
  box-shadow: inset 0 1px 0 rgba(153, 246, 228, 0.28);
}
html:not(.dark) .team-seemore-teal .team-seemore-ornate-inner {
  background: linear-gradient(135deg, #0f5257 0%, #0d6e7a 52%, #0c4a6e 100%);
  color: #ffffff !important;
}
.team-seemore-teal .team-seemore-spark {
  background: linear-gradient(135deg, #fde08d, #5eead4);
  box-shadow: 0 0 8px rgba(94, 234, 212, 0.95);
}
.team-seemore-teal .team-seemore-arrow {
  background: linear-gradient(135deg, rgba(94, 234, 212, 0.25), rgba(245, 197, 66, 0.25));
  color: #fde08d;
  border: 1px solid rgba(94, 234, 212, 0.45);
}

/* Research Assistant Prestige Jewel Pill (Royal Sapphire + Liquid Gold Rim) */
.team-seemore-assistant {
  background: linear-gradient(125deg, #d4af37 0%, #fff4bd 24%, #38bdf8 50%, #1d4ed8 76%, #f5c542 100%);
  animation: bhhJewelRimFlow 3.6s ease infinite, bhhAssistantAuraPulse 2.6s ease-in-out infinite;
}
.team-seemore-assistant .team-seemore-ornate-inner {
  background: linear-gradient(135deg, #0b1633 0%, #152b63 52%, #0a1228 100%);
  color: #fff8db !important;
  box-shadow: inset 0 1px 0 rgba(253, 224, 141, 0.34);
}
html:not(.dark) .team-seemore-assistant .team-seemore-ornate-inner {
  background: linear-gradient(135deg, #172e6e 0%, #1e40af 52%, #132557 100%);
  color: #ffffff !important;
}
.team-seemore-assistant .team-seemore-spark {
  background: linear-gradient(135deg, #fff4bd, #f5c542);
  box-shadow: 0 0 9px rgba(245, 197, 66, 0.98);
}
.team-seemore-assistant .team-seemore-arrow {
  background: linear-gradient(135deg, #f5c542 0%, #fde08d 100%);
  color: #0b111d;
  box-shadow: 0 0 8px rgba(245, 197, 66, 0.65);
}

.team-seemore-blue {
  background: linear-gradient(135deg, rgba(29, 78, 216, 0.12), rgba(56, 189, 248, 0.16));
  color: #1e40af !important;
  border: 1.5px solid rgba(56, 189, 248, 0.55);
}
html.dark .team-seemore-blue {
  background: linear-gradient(135deg, rgba(37, 99, 235, 0.25), rgba(56, 189, 248, 0.18));
  color: #7dd3fc !important;
  border-color: rgba(56, 189, 248, 0.55);
}
.team-seemore-blue .team-seemore-arrow {
  background: rgba(56, 189, 248, 0.20);
}
.team-seemore-gold-soft {
  background: linear-gradient(135deg, rgba(212, 175, 55, 0.14), rgba(245, 197, 66, 0.18));
  color: #92400e !important;
  border: 1.5px solid rgba(212, 175, 55, 0.55);
}
html.dark .team-seemore-gold-soft {
  color: #fde08d !important;
  border-color: rgba(245, 197, 66, 0.55);
}
.team-seemore-gold-soft .team-seemore-arrow {
  background: rgba(245, 197, 66, 0.22);
}

/* ==========================================================================
   15D) CINEMATIC 3D UNFOLDING PROFILE DOSSIER CHART ANIMATIONS (V6)
   - True 3D perspective spring launch + Golden Laser Sheen Sweep
   - Hero Clip-Path Expansion + 3D Portrait Tilt-Pop
   - Self-Drawing Golden-Sapphire Chart Spine + Racing Energy Orb
   - Branching Connector Shoots + Sonar Dot Ripples + 3D Card Unfold Cascade
   ========================================================================== */
#member-modal,
#news-modal,
#cert-modal {
  perspective: 1400px;
  -webkit-perspective: 1400px;
}

@keyframes bhhBackdropBloomIn {
  0%   { opacity: 0; }
  100% { opacity: 1; }
}
@keyframes bhhBackdropFadeOut {
  0%   { opacity: 1; }
  100% { opacity: 0; }
}

@keyframes bhhModal3DUnfold {
  0% {
    opacity: 0;
    transform: translate3d(0, 74px, -140px) rotateX(22deg) scale(0.80);
    filter: brightness(0.85);
  }
  58% {
    opacity: 1;
    transform: translate3d(0, -6px, 16px) rotateX(-2.2deg) scale(1.018);
    filter: brightness(1.05);
  }
  78% {
    transform: translate3d(0, 2px, 0) rotateX(0.8deg) scale(0.996);
    filter: brightness(1);
  }
  100% {
    opacity: 1;
    transform: translate3d(0, 0, 0) rotateX(0deg) scale(1);
    filter: brightness(1);
  }
}

@keyframes bhhModal3DFoldOut {
  0% {
    opacity: 1;
    transform: translate3d(0, 0, 0) rotateX(0deg) scale(1);
  }
  100% {
    opacity: 0;
    transform: translate3d(0, 44px, -90px) rotateX(15deg) scale(0.86);
  }
}

.modal-animated.modal-open {
  animation: bhhBackdropBloomIn 0.34s cubic-bezier(0.22, 1, 0.36, 1) both !important;
}
.modal-animated.modal-open > div {
  transform-origin: center 70%;
  transform-style: preserve-3d;
  animation: bhhModal3DUnfold 0.68s cubic-bezier(0.22, 1, 0.36, 1) both !important;
  will-change: transform, opacity;
}
.modal-animated.modal-closing {
  animation: bhhBackdropFadeOut 0.28s ease both !important;
}
.modal-animated.modal-closing > div {
  transform-origin: center 70%;
  animation: bhhModal3DFoldOut 0.28s cubic-bezier(0.4, 0, 0.2, 1) both !important;
}

/* Golden Diagonal Laser Sheen Sweeping Across the Dossier on Open */
@keyframes bhhDossierSheen {
  0%   { transform: translateX(-140%) skewX(-22deg); opacity: 0; }
  18%  { opacity: 0.9; }
  85%  { opacity: 0.65; }
  100% { transform: translateX(260%) skewX(-22deg); opacity: 0; }
}
.member-chart-dossier {
  position: relative;
}
.bhh-dossier-sheen {
  position: absolute;
  top: -12px;
  bottom: -12px;
  left: 0;
  width: 38%;
  pointer-events: none;
  z-index: 30;
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(245, 197, 66, 0.14) 32%,
    rgba(255, 248, 210, 0.42) 50%,
    rgba(56, 189, 248, 0.18) 68%,
    transparent 100%
  );
  animation: bhhDossierSheen 1.05s cubic-bezier(0.22, 1, 0.36, 1) 0.12s both;
}

/* Top Hero Banner Expand + Portrait 3D Pop */
@keyframes bhhHeroExpand {
  0% {
    opacity: 0;
    clip-path: inset(0 18% 0 18% round 1.5rem);
    transform: translateY(14px) scale(0.94);
  }
  100% {
    opacity: 1;
    clip-path: inset(0 0% 0 0% round 1.5rem);
    transform: translateY(0) scale(1);
  }
}
@keyframes bhhPortraitPop {
  0% {
    opacity: 0;
    transform: scale(0.55) rotate(-10deg) translateY(18px);
  }
  65% {
    opacity: 1;
    transform: scale(1.07) rotate(2deg) translateY(-3px);
  }
  100% {
    opacity: 1;
    transform: scale(1) rotate(0deg) translateY(0);
  }
}
@keyframes bhhHeroTextIn {
  0% {
    opacity: 0;
    transform: translateY(18px);
  }
  100% {
    opacity: 1;
    transform: translateY(0);
  }
}
.member-chart-hero {
  animation: bhhHeroExpand 0.62s cubic-bezier(0.16, 1, 0.3, 1) 0.08s both;
}
.member-chart-portrait {
  animation: bhhPortraitPop 0.72s cubic-bezier(0.34, 1.56, 0.64, 1) 0.18s both;
}
.member-chart-hero-info > * {
  animation: bhhHeroTextIn 0.52s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.member-chart-hero-info > *:nth-child(1) { animation-delay: 0.22s; }
.member-chart-hero-info > *:nth-child(2) { animation-delay: 0.30s; }
.member-chart-hero-info > *:nth-child(3) { animation-delay: 0.37s; }
.member-chart-hero-info > *:nth-child(4) { animation-delay: 0.43s; }
.member-chart-hero-info > *:nth-child(5) { animation-delay: 0.49s; }

/* Self-Drawing Vertical Chart Spine + Racing Luminous Energy Orb */
@keyframes bhhSpineDraw {
  0% {
    transform: scaleY(0);
    opacity: 0.2;
  }
  100% {
    transform: scaleY(1);
    opacity: 1;
  }
}
@keyframes bhhSpineOrbRace {
  0% {
    top: 4px;
    opacity: 0;
    transform: scale(0.5);
  }
  12% {
    opacity: 1;
    transform: scale(1.25);
  }
  85% {
    opacity: 0.95;
    transform: scale(1);
  }
  100% {
    top: calc(100% - 14px);
    opacity: 0;
    transform: scale(0.4);
  }
}
.profile-chart-spine {
  position: relative;
  padding-inline-start: 2.1rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.profile-chart-spine::before {
  content: '';
  position: absolute;
  top: 6px;
  bottom: 6px;
  inset-inline-start: 9px;
  width: 2.5px;
  border-radius: 9999px;
  background: linear-gradient(180deg, #fde08d 0%, #f5c542 28%, #38bdf8 65%, #d4af37 100%);
  box-shadow: 0 0 14px rgba(245, 197, 66, 0.65), 0 0 22px rgba(56, 189, 248, 0.35);
  transform-origin: top center;
  animation: bhhSpineDraw 0.82s cubic-bezier(0.22, 1, 0.36, 1) 0.24s both;
}
.profile-spine-beam {
  position: absolute;
  inset-inline-start: 5px;
  top: 4px;
  width: 10px;
  height: 10px;
  border-radius: 9999px;
  background: radial-gradient(circle, #ffffff 0%, #fde08d 45%, #38bdf8 100%);
  box-shadow: 0 0 12px #ffffff, 0 0 22px #f5c542, 0 0 32px #38bdf8;
  z-index: 8;
  pointer-events: none;
  animation: bhhSpineOrbRace 1.25s cubic-bezier(0.35, 0, 0.25, 1) 0.28s both;
}

/* Horizontal Branching Connector Shooting From Spine -> Card */
@keyframes bhhBranchShoot {
  0%   { transform: scaleX(0); opacity: 0; }
  100% { transform: scaleX(1); opacity: 1; }
}
.profile-chart-branch {
  position: absolute;
  top: 1.48rem;
  inset-inline-start: -1.18rem;
  width: 1.18rem;
  height: 2px;
  background: linear-gradient(90deg, #f5c542, #38bdf8);
  box-shadow: 0 0 8px rgba(56, 189, 248, 0.55);
  transform-origin: left center;
  animation: bhhBranchShoot 0.36s cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: calc(0.32s + var(--node-i, 0) * 0.115s);
}
html[dir="rtl"] .profile-chart-branch {
  transform-origin: right center;
  background: linear-gradient(270deg, #f5c542, #38bdf8);
}

/* Glowing Chart Node Dot + Expanding Sonar Ripple */
@keyframes bhhDotPop {
  0%   { transform: scale(0); opacity: 0; }
  65%  { transform: scale(1.45); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes bhhDotSonar {
  0%   { transform: scale(1); opacity: 0.9; }
  100% { transform: scale(2.8); opacity: 0; }
}
.profile-chart-dot {
  position: absolute;
  top: 1.12rem;
  inset-inline-start: -1.88rem;
  width: 14px;
  height: 14px;
  border-radius: 9999px;
  border: 2.5px solid #ffffff;
  z-index: 6;
  animation: bhhDotPop 0.44s cubic-bezier(0.34, 1.56, 0.64, 1) both;
  animation-delay: calc(0.28s + var(--node-i, 0) * 0.115s);
}
.profile-chart-dot::after {
  content: '';
  position: absolute;
  inset: -3px;
  border-radius: 9999px;
  border: 2px solid currentColor;
  animation: bhhDotSonar 0.95s ease-out both;
  animation-delay: calc(0.34s + var(--node-i, 0) * 0.115s);
}
html.dark .profile-chart-dot {
  border-color: #0d0d0d;
}
.profile-dot-gold {
  color: #f5c542;
  background: linear-gradient(135deg, #fff4bd, #d4af37);
  box-shadow: 0 0 12px rgba(245, 197, 66, 0.95);
}
.profile-dot-blue {
  color: #38bdf8;
  background: linear-gradient(135deg, #7dd3fc, #1d4ed8);
  box-shadow: 0 0 12px rgba(56, 189, 248, 0.95);
}

/* 3D Perspective Swing-In of Each Chart Card (LTR & RTL Mirrored) */
@keyframes bhhNodeCard3DIn {
  0% {
    opacity: 0;
    transform: perspective(900px) translate3d(34px, 14px, -40px) rotateY(-14deg) scale(0.93);
  }
  70% {
    opacity: 1;
    transform: perspective(900px) translate3d(-3px, -1px, 6px) rotateY(1.6deg) scale(1.008);
  }
  100% {
    opacity: 1;
    transform: perspective(900px) translate3d(0, 0, 0) rotateY(0deg) scale(1);
  }
}
@keyframes bhhNodeCard3DInRTL {
  0% {
    opacity: 0;
    transform: perspective(900px) translate3d(-34px, 14px, -40px) rotateY(14deg) scale(0.93);
  }
  70% {
    opacity: 1;
    transform: perspective(900px) translate3d(3px, -1px, 6px) rotateY(-1.6deg) scale(1.008);
  }
  100% {
    opacity: 1;
    transform: perspective(900px) translate3d(0, 0, 0) rotateY(0deg) scale(1);
  }
}
.profile-chart-node {
  position: relative;
}
.profile-chart-node > .profile-chart-card,
.profile-chart-node > .profile-chart-grid {
  animation: bhhNodeCard3DIn 0.58s cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: calc(0.36s + var(--node-i, 0) * 0.115s);
  will-change: transform, opacity;
}
html[dir="rtl"] .profile-chart-node > .profile-chart-card,
html[dir="rtl"] .profile-chart-node > .profile-chart-grid {
  animation-name: bhhNodeCard3DInRTL;
}

.profile-chart-card {
  border-radius: 1.15rem;
  padding: 1rem 1.15rem;
  background: #f8fafc;
  border: 1px solid rgba(148, 163, 184, 0.30);
  box-shadow: 0 8px 22px -12px rgba(15, 23, 42, 0.14);
  text-align: start;
  transition: transform 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease;
}
.profile-chart-card:hover {
  border-color: rgba(245, 197, 66, 0.65);
  box-shadow: 0 12px 26px -12px rgba(212, 175, 55, 0.28);
}
html.dark .profile-chart-card {
  background: rgba(255, 255, 255, 0.045);
  border-color: rgba(255, 255, 255, 0.12);
  box-shadow: 0 10px 26px -12px rgba(0, 0, 0, 0.65);
}
.profile-node-head {
  font-size: 0.72rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  display: flex;
  align-items: center;
  gap: 0.45rem;
  margin-bottom: 0.45rem;
}

/* Staggered Skill Chip Pop Inside Skills Node */
@keyframes bhhSkillPop {
  0%   { opacity: 0; transform: scale(0.65) translateY(8px); }
  75%  { opacity: 1; transform: scale(1.06) translateY(-1px); }
  100% { opacity: 1; transform: scale(1) translateY(0); }
}
.profile-skill-chip {
  animation: bhhSkillPop 0.38s cubic-bezier(0.34, 1.56, 0.64, 1) both;
  animation-delay: calc(0.55s + var(--chip-i, 0) * 0.045s);
}

#member-modal > div > button[aria-label="Close"] {
  z-index: 40 !important;
  background: rgba(10, 15, 28, 0.82) !important;
  color: #fde08d !important;
  border: 1px solid rgba(245, 197, 66, 0.65) !important;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.45);
}
#member-modal > div > button[aria-label="Close"]:hover {
  background: #f5c542 !important;
  color: #05070c !important;
}

/* --- 15E) Calm Top-Right Country Abbreviation Badge (AF / IN) on Team Cards --- */
@keyframes bhhCountryCalmFloat {
  0%, 100% {
    transform: translateY(0px);
  }
  50% {
    transform: translateY(-2.5px);
  }
}
@keyframes bhhCountryCalmBreath {
  0%, 100% {
    opacity: 0.72;
    transform: scale(0.92);
  }
  50% {
    opacity: 1;
    transform: scale(1.12);
  }
}
@keyframes bhhCountryCalmSheen {
  0%, 72% {
    transform: translateX(-160%) skewX(-20deg);
    opacity: 0;
  }
  82% {
    opacity: 0.55;
  }
  96%, 100% {
    transform: translateX(260%) skewX(-20deg);
    opacity: 0;
  }
}

.team-country-badge {
  position: absolute;
  top: 14px;
  right: 14px;
  z-index: 22;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px 4px 8px;
  border-radius: 9999px;
  font-family: 'DM Sans', 'Plus Jakarta Sans', sans-serif !important;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.10em;
  line-height: 1;
  user-select: none;
  pointer-events: auto;
  animation: bhhCountryCalmFloat 5.8s ease-in-out infinite;
  transition: transform 0.35s ease, box-shadow 0.35s ease, border-color 0.35s ease;
}
.team-country-badge::after {
  content: '';
  position: absolute;
  top: -10%;
  bottom: -10%;
  left: 0;
  width: 42%;
  pointer-events: none;
  background: linear-gradient(90deg, transparent, rgba(255, 250, 224, 0.55), transparent);
  animation: bhhCountryCalmSheen 7.5s ease-in-out infinite;
}
.team-country-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  flex-shrink: 0;
  animation: bhhCountryCalmBreath 4.6s ease-in-out infinite;
}
.team-country-code {
  position: relative;
  z-index: 2;
}

/* AF (Afghanistan) — Refined Gold & Sapphire Calm Tone */
.team-country-af {
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.92), rgba(248, 250, 252, 0.88));
  color: #1e3a8a;
  border: 1px solid rgba(212, 175, 55, 0.55);
  box-shadow: 0 4px 12px -4px rgba(15, 23, 42, 0.14), 0 0 10px rgba(212, 175, 55, 0.14);
}
html.dark .team-country-af {
  background: linear-gradient(135deg, rgba(16, 22, 38, 0.88), rgba(9, 13, 24, 0.90));
  color: #fde08d;
  border-color: rgba(245, 197, 66, 0.45);
  box-shadow: 0 4px 14px -4px rgba(0, 0, 0, 0.65), 0 0 12px rgba(245, 197, 66, 0.14);
}
.team-country-af .team-country-dot {
  background: linear-gradient(135deg, #f5c542, #38bdf8);
  box-shadow: 0 0 6px rgba(245, 197, 66, 0.72);
}

/* IN (India — Academic Advisor) — Refined Teal & Warm Gold Calm Tone */
.team-country-in {
  background: linear-gradient(135deg, rgba(240, 253, 250, 0.94), rgba(224, 242, 254, 0.88));
  color: #0f766e;
  border: 1px solid rgba(20, 184, 166, 0.58);
  box-shadow: 0 4px 12px -4px rgba(13, 148, 136, 0.18), 0 0 10px rgba(20, 184, 166, 0.18);
}
html.dark .team-country-in {
  background: linear-gradient(135deg, rgba(7, 36, 40, 0.90), rgba(8, 25, 42, 0.92));
  color: #5eead4;
  border-color: rgba(94, 234, 212, 0.48);
  box-shadow: 0 4px 14px -4px rgba(0, 0, 0, 0.65), 0 0 12px rgba(20, 184, 166, 0.22);
}
.team-country-in .team-country-dot {
  background: linear-gradient(135deg, #f59e0b, #14b8a6);
  box-shadow: 0 0 6px rgba(94, 234, 212, 0.78);
}
`;
      document.head.appendChild(st);
    }

    function openModal(id) {
      ensureTeamChartFxStyles();
      const el = document.getElementById(id);
      if (!el) return;
      if (el.__closeTimer) {
        clearTimeout(el.__closeTimer);
        el.__closeTimer = null;
      }
      el.classList.remove('hidden', 'modal-closing', 'modal-open');
      el.classList.add('flex', 'modal-animated');
      void el.offsetWidth;
      el.classList.add('modal-open');
      const innerPanel = el.firstElementChild;
      if (innerPanel) innerPanel.scrollTop = 0;
      document.body.style.overflow = 'hidden';
    }

    function closeModal(id) {
      const el = document.getElementById(id);
      if (!el || el.classList.contains('hidden')) return;
      el.classList.remove('modal-open');
      el.classList.add('modal-closing');
      clearTimeout(el.__closeTimer);
      el.__closeTimer = setTimeout(() => {
        el.classList.add('hidden');
        el.classList.remove('flex', 'modal-closing');
        const anyOpen = ['member-modal', 'news-modal', 'cert-modal'].some((mid) => {
          const m = document.getElementById(mid);
          return m && !m.classList.contains('hidden');
        });
        if (!anyOpen) document.body.style.overflow = '';
      }, 290);
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        ['member-modal', 'news-modal', 'cert-modal'].forEach(closeModal);
        toggleMobileMenu(false);
      }
    });

    function applyI18nOverride(targetObj, pathKey, i18nVal) {
      if (!i18nVal || typeof i18nVal !== 'object') return;
      ['en', 'da', 'ps'].forEach((lang) => {
        const v = (i18nVal[lang] || '').trim();
        if (v && targetObj[lang]) {
          const parts = pathKey.split('.');
          let cur = targetObj[lang];
          for (let i = 0; i < parts.length - 1; i++) cur = cur[parts[i]];
          cur[parts[parts.length - 1]] = v;
        }
      });
    }

    async function loadSupabaseContent(forceReload = false) {
      if (supabaseContentLoaded && !forceReload) return;
      if (!document.body) return;
      if (!window.supabase || typeof window.supabase.createClient !== 'function') return;
      supabaseContentLoaded = true;

      try {
        if (!supabaseClient) {
          supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
        }

        const tab = (document.body.dataset && document.body.dataset.page) || currentTab || 'home';
        currentTab = tab;
        const jobs = {};

        jobs.settings = supabaseClient.from('site_settings').select('*').eq('key', 'main').maybeSingle();

        if (tab === 'home') {
          jobs.news = supabaseClient.from('news_items').select('*').order('created_at', { ascending: false }).limit(10);
          jobs.learn_lite = supabaseClient.from('learn_articles').select('id,tag,title,image_url,item_date,author,created_at').order('created_at', { ascending: false }).limit(12);
          jobs.pubs_lite = supabaseClient.from('publications').select('id,status');
          jobs.research_lite = supabaseClient.from('research_projects').select('id,status');
        } else if (tab === 'guide') {
          jobs.learn = supabaseClient.from('learn_articles').select('*').order('created_at', { ascending: false });
        } else if (tab === 'gallery') {
          jobs.gallery = supabaseClient.from('gallery_items').select('*').order('created_at', { ascending: false });
        } else if (tab === 'certificates') {
          jobs.certificates = supabaseClient.from('certificates').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: false });
        } else if (tab === 'publications') {
          jobs.publications = supabaseClient.from('publications').select('*').order('sort_order', { ascending: false }).order('created_at', { ascending: false });
        } else if (tab === 'research') {
          jobs.research = supabaseClient.from('research_projects').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: false });
        } else if (tab === 'team' || tab === 'about') {
          jobs.team = supabaseClient.from('team_members').select('*').order('tier', { ascending: true }).order('sort_order', { ascending: true }).order('created_at', { ascending: true });
        } else if (tab === 'news') {
          jobs.news = supabaseClient.from('news_items').select('*').order('created_at', { ascending: false });
        }

        const keys = Object.keys(jobs);
        const resultsArr = await Promise.all(keys.map((k) => jobs[k]));
        const resMap = {};
        keys.forEach((k, i) => { resMap[k] = resultsArr[i]; });

        let needsBgRefresh = false;

        if (resMap.settings) {
          const setRes = resMap.settings;
          if (!setRes.error && setRes.data && setRes.data.value && typeof setRes.data.value === 'object') {
            needsBgRefresh = applySiteSettingsObject(setRes.data.value);
            saveTableCache('settings', setRes.data.value);
            dataLoadState.settings = 'ready';
          } else if (!setRes.error) {
            dataLoadState.settings = 'ready';
          } else if (dataLoadState.settings !== 'ready') {
            dataLoadState.settings = 'error';
          }
        }

        const pubRes = resMap.publications || resMap.pubs_lite;
        if (pubRes) {
          if (!pubRes.error && Array.isArray(pubRes.data)) {
            publicationsData = pubRes.data.map((row) => ({
              id: row.id,
              category: row.category || '',
              year: row.year_text || '',
              sortOrder: typeof row.sort_order === 'number' && row.sort_order > 0 ? row.sort_order : undefined,
              status: row.status || 'published',
              title: row.title || '',
              journal: row.journal || '',
              doi: row.doi || '',
              citation: row.citation || row.title || '',
              createdAt: row.created_at || '',
            }));
            saveTableCache(resMap.publications ? 'publications' : 'pubs_lite', publicationsData);
            dataLoadState.publications = 'ready';
          } else if (dataLoadState.publications !== 'ready') {
            dataLoadState.publications = 'error';
          }
        }

        const resRes = resMap.research || resMap.research_lite;
        if (resRes) {
          if (!resRes.error && Array.isArray(resRes.data)) {
            researchData = resRes.data.map((row) => ({
              id: row.id,
              status: row.status || 'active',
              icon: row.icon || 'fa-flask',
              title: row.title || '',
              focusArea: row.focus_area || '',
              metaType: row.meta_type || 'location',
              metaValue: row.meta_value || '',
              methodology: row.methodology || '',
              createdAt: row.created_at || '',
            }));
            saveTableCache(resMap.research ? 'research' : 'research_lite', researchData);
            dataLoadState.research = 'ready';
          } else if (dataLoadState.research !== 'ready') {
            dataLoadState.research = 'error';
          }
        }

        if (resMap.team) {
          const teamRes = resMap.team;
          if (!teamRes.error && Array.isArray(teamRes.data)) {
            const mapMember = (row) => {
              const nameStr = row.name || '';
              const autoInit = nameStr.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || 'BH';
              const skillsArr = Array.isArray(row.skills) ? row.skills : [];
              return {
                id: row.id,
                tier: row.tier,
                name: nameStr,
                initials: row.initials || autoInit,
                photo: row.photo_url || './male.png',
                role: row.role || '',
                shortRole: row.short_role || row.role || '',
                department: row.department || '',
                information: parseI18nField(row.information),
                interests: row.interests || '',
                expertise: row.expertise || '',
                skills: skillsArr,
                skillsList: skillsArr,
                project: row.project || '',
                focus: row.focus || '',
                gradYear: row.grad_year || '',
                email: row.email || '',
                orcid: row.orcid || '',
                linkedin: row.linkedin || '',
                scholar: row.scholar || '',
                biography: Array.isArray(row.biography) ? row.biography : [],
                positions: Array.isArray(row.positions) ? row.positions : [],
                committees: Array.isArray(row.committees) ? row.committees : [],
                education: Array.isArray(row.education) ? row.education : [],
              };
            };
            const mapped = teamRes.data.map(mapMember);
            teamData = {
              lead: mapped.find((m) => m.tier === 1) || null,
              advisors: mapped.filter((m) => m.tier === 5),
              assistants: mapped.filter((m) => m.tier === 2),
              students: mapped.filter((m) => m.tier === 3),
              graduates: mapped.filter((m) => m.tier === 4),
            };
            saveTableCache('team', teamData);
            dataLoadState.team = 'ready';
          } else if (dataLoadState.team !== 'ready') {
            dataLoadState.team = 'error';
          }
        }

        if (resMap.news) {
          const newsRes = resMap.news;
          if (!newsRes.error && Array.isArray(newsRes.data)) {
            newsData = newsRes.data.map((row) => ({
              id: row.id,
              image: row.image_url || '',
              category: parseI18nField(row.category) || 'Publication',
              date: parseI18nField(row.item_date),
              author: parseI18nField(row.author),
              readTime: parseI18nField(row.read_time),
              doi: row.doi || '',
              paperTitle: row.paper_title || '',
              title: parseI18nField(row.title),
              excerpt: parseI18nField(row.excerpt),
              intro: parseI18nField(row.intro),
              overview: parseI18nField(row.overview),
              keyFindings: Array.isArray(row.key_findings) ? row.key_findings : [],
              methodology: Array.isArray(row.methodology) ? row.methodology : [],
              significance: Array.isArray(row.significance) ? row.significance : [],
              conclusion: parseI18nField(row.conclusion),
              createdAt: row.created_at || '',
            }));
            newsData = sortItemsByDateDesc(newsData, (n) => getLocalizedField(n.date));
            newsIdx = 0;
            saveTableCache('news', newsData);
            dataLoadState.news = 'ready';
          } else if (dataLoadState.news !== 'ready') {
            dataLoadState.news = 'error';
          }
        }

        if (resMap.gallery) {
          const galRes = resMap.gallery;
          if (!galRes.error && Array.isArray(galRes.data)) {
            galleryData = galRes.data.map((row) => ({
              id: row.id,
              category: row.category || 'lab',
              image: row.image_url || '',
              icon: row.category === 'lab' ? 'fa-microscope' : (row.category === 'team' ? 'fa-users' : 'fa-clipboard-list'),
              location: parseI18nField(row.location),
              title: parseI18nField(row.title),
              desc: parseI18nField(row.description),
              date: parseI18nField(row.item_date),
              createdAt: row.created_at || '',
            }));
            saveTableCache('gallery', galleryData);
            dataLoadState.gallery = 'ready';
          } else if (dataLoadState.gallery !== 'ready') {
            dataLoadState.gallery = 'error';
          }
        }

        const learnRes = resMap.learn || resMap.learn_lite;
        if (learnRes) {
          if (!learnRes.error && Array.isArray(learnRes.data)) {
            const grads = [
              'linear-gradient(135deg, #155e75, #14532d)',
              'linear-gradient(135deg, #0c4a6e, #1e293b)',
              'linear-gradient(135deg, #1b4d3e, #1e3a5f)',
              'linear-gradient(135deg, #1e3a8a, #334155)',
            ];
            learnData = learnRes.data.map((row, idx) => ({
              id: row.id,
              tag: parseI18nField(row.tag) || 'Learn',
              image: row.image_url || '',
              fallbackImg: 'https://picsum.photos/id/15/1200/700',
              fallbackGrad: grads[idx % grads.length],
              title: parseI18nField(row.title),
              content: parseI18nField(row.content || ''),
              date: parseI18nField(row.item_date),
              author: parseI18nField(row.author) || 'BioHealth Hub',
              isHot: Boolean(row.is_hot),
              hasDbViews: row.views !== undefined && row.views !== null && row.views !== '' && !isNaN(Number(row.views)),
              dbViews: (row.views !== undefined && row.views !== null && row.views !== '' && !isNaN(Number(row.views))) ? Math.max(0, parseInt(row.views, 10)) : null,
              createdAt: row.created_at || '',
            }));
            diamondIdx = 0;
            saveTableCache(resMap.learn ? 'learn' : 'learn_lite', learnData);
            dataLoadState.learn = 'ready';
          } else if (dataLoadState.learn !== 'ready') {
            dataLoadState.learn = 'error';
          }
        }

        if (resMap.certificates) {
          const certRes = resMap.certificates;
          if (!certRes.error && Array.isArray(certRes.data)) {
            certificatesData = certRes.data.map((row, idx) => ({
              id: row.id,
              slot: idx + 1,
              image: row.image_url || '',
              title: parseI18nField(row.title),
              issuer: parseI18nField(row.issuer),
              year: row.cert_year || '',
              createdAt: row.created_at || '',
            }));
            saveTableCache('certificates', certificatesData);
            dataLoadState.certificates = 'ready';
          } else if (dataLoadState.certificates !== 'ready') {
            dataLoadState.certificates = 'error';
          }
        }

        if (tab === 'guide' && learnData.length) {
          const targetArticle = new URLSearchParams(window.location.search).get('article');
          if (targetArticle) {
            const sortedLearn = sortItemsByDateDesc(learnData, (it) => getLocalizedField(it.date));
            const foundIdx = sortedLearn.findIndex((x) => x.id === targetArticle);
            if (foundIdx >= learnVisibleCount) {
              learnVisibleCount = foundIdx + 1;
            }
          }
        }

        if (needsBgRefresh) {
          homeBgIdx = 0;
          initNatureBackdrops();
        } else if (tab === 'home') {
          initDiamondSlots();
        }
        renderAll();
        ensureDynamicTranslationsForLang(currentLang);
      } catch (err) {
        console.warn('Supabase sync failed:', err);
        supabaseContentLoaded = false;
        getNeededTablesForTab(currentTab).forEach((k) => {
          if (dataLoadState[k] !== 'ready') dataLoadState[k] = 'error';
        });
        renderAll();
      }
    }

    // === 3D INTERACTIVE HOVER REACTION (DESKTOP CURSOR, ALL TABS) ===
    function init3DTiltEffect() {
      if (window.__bhh3DTiltBound) return;
      if (!window.matchMedia || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
      window.__bhh3DTiltBound = true;

      const SELECTOR = '.lift-card, .learn-card-shell, .chamfer-outer, .news-ribbon-shell';
      let activeCard = null;

      function resetCard(card) {
        if (!card) return;
        card.classList.remove('is-tilting');
        card.classList.add('is-resetting');
        card.style.transform = '';
      }

      let rafId = 0;
      let isScrolling = false;
      let scrollResetTimer = 0;

      window.addEventListener('scroll', () => {
        isScrolling = true;
        if (activeCard) {
          resetCard(activeCard);
          activeCard = null;
        }
        clearTimeout(scrollResetTimer);
        scrollResetTimer = setTimeout(() => { isScrolling = false; }, 140);
      }, { passive: true });

      document.addEventListener('pointermove', (e) => {
        if (isScrolling) return;
        const card = e.target && e.target.closest ? e.target.closest(SELECTOR) : null;
        if (activeCard && activeCard !== card) {
          resetCard(activeCard);
          activeCard = null;
        }
        if (!card) return;
        const clientX = e.clientX;
        const clientY = e.clientY;
        if (rafId) return;
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          if (isScrolling) return;
          activeCard = card;
          card.classList.add('tilt-3d-card', 'is-tilting');
          card.classList.remove('is-resetting');
          const rect = card.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const px = (clientX - rect.left) / rect.width;
          const py = (clientY - rect.top) / rect.height;
          const isLarge = rect.width > 640 || rect.height > 420;
          const maxTilt = isLarge ? 3.5 : 6.5;
          const rotateX = ((0.5 - py) * 2 * maxTilt).toFixed(2);
          const rotateY = ((px - 0.5) * 2 * maxTilt).toFixed(2);
          card.style.setProperty('--tilt-x', `${(px * 100).toFixed(1)}%`);
          card.style.setProperty('--tilt-y', `${(py * 100).toFixed(1)}%`);
          card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-5px)`;
        });
      }, { passive: true });

      document.addEventListener('pointerleave', () => {
        if (activeCard) {
          resetCard(activeCard);
          activeCard = null;
        }
      });

      window.addEventListener('blur', () => {
        if (activeCard) {
          resetCard(activeCard);
          activeCard = null;
        }
      });
    }

    function handleInitialQueryParams() {
      const params = new URLSearchParams(window.location.search);
      const filterParam = params.get('filter');
      if (filterParam && currentTab === 'publications') {
        currentPubFilter = filterParam;
      }
      const memberParam = params.get('member');
      if (memberParam && currentTab === 'team') {
        setTimeout(() => {
          const el = document.getElementById(`member-card-${memberParam}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.add('ring-2', 'ring-gold-400');
            setTimeout(() => el.classList.remove('ring-2', 'ring-gold-400'), 2000);
          }
        }, 220);
      }
      const articleParam = params.get('article');
      if (articleParam && currentTab === 'guide') {
        setTimeout(() => {
          const el = document.getElementById(`learn-article-${articleParam}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            el.classList.add('ring-2', 'ring-gold-400');
            setTimeout(() => el.classList.remove('ring-2', 'ring-gold-400'), 2000);
          }
        }, 220);
      }
    }

    // === HEADER BRAND CONTRAST ON ALL TABS (DARK BANNER -> LIGHT CONTENT) ===
    function initBrandHeaderContrast() {
      if (window.__bhhBrandContrastBound) return;
      window.__bhhBrandContrastBound = true;

      if (!document.getElementById('bhh-brand-contrast-style')) {
        const st = document.createElement('style');
        st.id = 'bhh-brand-contrast-style';
        st.textContent = `
          html.dark body:not([data-page="home"]) .header-left-dip .brand-main-word,
          html.dark body:not([data-page="home"]) .header-left-dip .text-slate-900 {
            color: #ffffff !important;
            text-shadow: 0 2px 10px rgba(0, 0, 0, 0.78);
          }
          html.dark body:not([data-page="home"]) #nav-subtitle {
            color: #7dd3fc !important;
            text-shadow: 0 1px 8px rgba(0, 0, 0, 0.78);
          }
          html:not(.dark) body:not([data-page="home"]) .header-left-dip .brand-main-word,
          html:not(.dark) body:not([data-page="home"]) .header-left-dip .text-slate-900 {
            color: #0f172a !important;
            text-shadow: 0 1px 6px rgba(255, 255, 255, 0.9);
          }
          html:not(.dark) body:not([data-page="home"]) #nav-subtitle {
            color: #1e40af !important;
            text-shadow: 0 1px 6px rgba(255, 255, 255, 0.9);
          }
        `;
        document.head.appendChild(st);
      }

      const syncBrandContrast = () => {
        if (!document.body || currentTab === 'home') return;
        const banner = document.querySelector('.tab-banner');
        const threshold = banner ? Math.max(140, banner.offsetHeight - 72) : 220;
        document.body.classList.toggle('header-over-light', window.scrollY > threshold);
      };

      syncBrandContrast();
      window.addEventListener('scroll', syncBrandContrast, { passive: true });
      window.addEventListener('resize', syncBrandContrast, { passive: true });
    }

    // === RESILIENT SUPABASE SYNC (POLLS + FALLBACK CDN + CLEAN ERROR RETRY) ===
    function scheduleSupabaseSync(forceReload = false) {
      if (window.supabase && typeof window.supabase.createClient === 'function') {
        loadSupabaseContent(forceReload).then(() => {
          handleInitialQueryParams();
        });
        return;
      }
      let attempts = 0;
      let fallbackInjected = false;
      const poll = setInterval(() => {
        attempts += 1;
        if (window.supabase && typeof window.supabase.createClient === 'function') {
          clearInterval(poll);
          loadSupabaseContent(forceReload).then(() => {
            handleInitialQueryParams();
          });
          return;
        }
        if (attempts === 14 && !fallbackInjected) {
          fallbackInjected = true;
          const sc = document.createElement('script');
          sc.src = 'https://unpkg.com/@supabase/supabase-js@2';
          sc.async = true;
          document.head.appendChild(sc);
        }
        if (attempts >= 40) {
          clearInterval(poll);
          let changed = false;
          getNeededTablesForTab(currentTab).forEach((k) => {
            if (dataLoadState[k] === 'loading') {
              dataLoadState[k] = 'error';
              changed = true;
            }
          });
          if (changed) renderAll();
        }
      }, 250);
    }

    function bootstrapBioHealthHub() {
      if (window.__bhhInitialized) return;
      window.__bhhInitialized = true;
      try {
        currentTab = (document.body && document.body.dataset && document.body.dataset.page) || 'home';
        injectPerfStyles();
        ensureTeamChartFxStyles();

        let savedTheme = 'light';
        let savedLang = 'en';
        try {
          savedTheme = localStorage.getItem('bhh_theme') || 'light';
          savedLang = localStorage.getItem('bhh_lang') || 'en';
        } catch (_) {}

        if (savedTheme === 'dark') {
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.classList.remove('dark');
        }
        const themeIcon = document.getElementById('theme-icon');
        if (themeIcon) {
          themeIcon.className = savedTheme === 'dark' ? 'fas fa-sun text-sm' : 'fas fa-moon text-sm';
        }

        hydrateCachedDataForCurrentTab();
        handleInitialQueryParams();
        initNatureBackdrops();
        setLanguage(['en', 'da', 'ps'].includes(savedLang) ? savedLang : 'en');
        initBrandHeaderContrast();
        init3DTiltEffect();

        if (currentTab === 'home') {
          initHeroFrameLightOrbs();
          startHomeBgSlideshow();
          startDiamondCascade();
          startNewsSlider();
        }
        scheduleSupabaseSync(false);
      } catch (err) {
        console.error('Initialization error:', err);
      }
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bootstrapBioHealthHub);
    } else {
      bootstrapBioHealthHub();
    }
