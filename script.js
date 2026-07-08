(() => {
  "use strict";

  const storageKey = "kokoro-capsule-state-v1";
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const categories = ["All categories", "Personal", "Travel", "Family", "Dreams", "Gratitude", "Milestone"];
  const moods = ["All moods", "Hopeful", "Nostalgic", "Joyful", "Calm", "Brave", "Bittersweet"];
  const visibilityOptions = ["All visibility", "Private", "Public", "Friends Only"];
  const weatherModes = ["sakura", "fireflies", "rain", "snow", "lantern", "meteor"];
  const quotes = [
    "The moon remembers what the day forgets.",
    "Even a quiet moment can become a constellation.",
    "Kokoro no naka ni hikari ga aru.",
    "A memory is a lantern carried by the heart.",
    "Future joy begins as a small sealed note.",
    "What is precious should arrive slowly."
  ];

  const els = {};
  const state = loadState();
  const runtime = {
    route: "home",
    pointer: { x: window.innerWidth / 2, y: window.innerHeight / 2, tx: 0, ty: 0 },
    particles: [],
    lanterns: [],
    calendarDate: new Date(),
    weather: state.weather || "sakura",
    visible: true,
    lastRareEvent: 0,
    raf: 0
  };

  document.addEventListener("DOMContentLoaded", init);

  function init() {
    cacheElements();
    setInitialDate();
    seedDemoIfEmpty();
    applyProfile();
    applyTimeTheme();
    buildLanterns();
    buildFilters();
    bindEvents();
    routeTo(location.hash.replace("#", "") || "home");
    renderAll();
    initCanvas();
    updateCountdowns();
    setInterval(updateCountdowns, 1000);
    setInterval(rotateWeather, 180000);
    setInterval(spawnRareEvent, 26000);
    setTimeout(() => els.loading.classList.add("hidden"), 850);
    if (!state.profile.name) setTimeout(() => els.profileDialog.showModal(), 900);
  }

  function cacheElements() {
    const id = (name) => document.getElementById(name);
    els.canvas = id("world-canvas");
    els.loading = id("loading-screen");
    els.cursor = document.querySelector(".cursor-aura");
    els.trail = document.querySelector(".mouse-trail");
    els.layers = [...document.querySelectorAll(".layer")];
    els.navItems = [...document.querySelectorAll("[data-route]")];
    els.views = [...document.querySelectorAll(".view")];
    els.sidebar = id("sidebar");
    els.menuToggle = id("menu-toggle");
    els.weatherBtn = id("weather-btn");
    els.globalSearch = id("global-search");
    els.gallerySearch = id("gallery-search");
    els.profileDialog = id("profile-dialog");
    els.avatarButton = id("avatar-button");
    els.profileName = id("profile-name-label");
    els.profileTheme = id("profile-theme-label");
    els.dailyQuote = id("daily-quote");
    els.form = id("capsule-form");
    els.settingsForm = id("settings-form");
    els.dropZone = id("drop-zone");
    els.imageUpload = id("image-upload");
    els.imagePreview = id("image-preview");
    els.moodDetector = id("mood-detector");
    els.capsuleGrid = id("capsule-grid");
    els.galleryGrid = id("gallery-grid");
    els.empty = id("capsules-empty");
    els.filterCategory = id("filter-category");
    els.filterMood = id("filter-mood");
    els.filterVisibility = id("filter-visibility");
    els.filterLock = id("filter-lock");
    els.sort = id("sort-capsules");
    els.exportJson = id("export-json");
    els.importJson = id("import-json");
    els.calendar = id("calendar");
    els.calendarTitle = id("calendar-title");
    els.prevMonth = id("prev-month");
    els.nextMonth = id("next-month");
    els.dateDrawer = id("date-drawer");
    els.unlockDialog = id("unlock-dialog");
    els.unlockTitle = id("unlock-title");
    els.unlockMessage = id("unlock-message");
    els.unlockEmoji = id("unlock-emoji");
    els.unlockImage = id("unlock-image");
    els.toastStack = id("toast-stack");
    els.badges = id("badges");
  }

  function loadState() {
    const fallback = {
      profile: { avatar: "月", name: "", theme: "night", rain: false, snow: false },
      capsules: [],
      createdDays: [],
      weather: "sakura"
    };
    try {
      return { ...fallback, ...JSON.parse(localStorage.getItem(storageKey) || "{}") };
    } catch {
      return fallback;
    }
  }

  function saveState() {
    localStorage.setItem(storageKey, JSON.stringify(state));
  }

  function seedDemoIfEmpty() {
    if (state.capsules.length) return;
    const now = Date.now();
    state.capsules = [
      {
        id: cryptoId(),
        title: "Moonlit promise",
        message: "When this opens, remember how brave the beginning felt.",
        category: "Dreams",
        mood: "Hopeful",
        color: "moon",
        emoji: "🌙",
        visibility: "Private",
        image: "",
        audioName: "",
        createdAt: new Date(now - 86400000).toISOString(),
        unlockDate: new Date(now + 86400000 * 3 + 3600000).toISOString(),
        opened: false
      },
      {
        id: cryptoId(),
        title: "First little victory",
        message: "This already happened, so open it and let the valley celebrate.",
        category: "Milestone",
        mood: "Joyful",
        color: "sakura",
        emoji: "✨",
        visibility: "Public",
        image: "",
        audioName: "",
        createdAt: new Date(now - 86400000 * 5).toISOString(),
        unlockDate: new Date(now - 3600000).toISOString(),
        opened: false
      }
    ];
    saveState();
  }

  function bindEvents() {
    els.navItems.forEach((item) => {
      item.addEventListener("click", () => routeTo(item.dataset.route));
    });

    els.menuToggle.addEventListener("click", () => els.sidebar.classList.toggle("open"));
    els.weatherBtn.addEventListener("click", () => setWeather(nextWeather()));
    els.globalSearch.addEventListener("input", renderCapsules);
    els.gallerySearch.addEventListener("input", renderGallery);
    [els.filterCategory, els.filterMood, els.filterVisibility, els.filterLock, els.sort].forEach((input) => {
      input.addEventListener("change", renderCapsules);
    });

    document.addEventListener("keydown", (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        els.globalSearch.focus();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "n") {
        event.preventDefault();
        routeTo("create");
      }
      if (event.key === "Escape") els.sidebar.classList.remove("open");
    });

    document.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("visibilitychange", () => {
      runtime.visible = !document.hidden;
      if (runtime.visible && !runtime.raf) animateCanvas();
    });
    window.addEventListener("scroll", handleParallax, { passive: true });
    window.addEventListener("resize", resizeCanvas);

    document.querySelectorAll(".magnetic").forEach((button) => {
      button.addEventListener("pointermove", magneticMove);
      button.addEventListener("pointerleave", () => button.style.transform = "");
    });

    els.form.addEventListener("submit", createCapsule);
    els.form.message.addEventListener("input", updateMoodDetector);
    els.imageUpload.addEventListener("change", previewImage);
    ["dragenter", "dragover"].forEach((name) => els.dropZone.addEventListener(name, dragOver));
    ["dragleave", "drop"].forEach((name) => els.dropZone.addEventListener(name, dragDone));
    els.dropZone.addEventListener("drop", handleDrop);

    els.profileDialog.addEventListener("close", saveProfileFromDialog);
    els.avatarButton.addEventListener("click", () => els.profileDialog.showModal());
    document.querySelectorAll(".dialog-close").forEach((button) => {
      button.addEventListener("click", () => button.closest("dialog").close());
    });

    els.settingsForm.addEventListener("submit", saveSettings);
    els.exportJson.addEventListener("click", exportJson);
    els.importJson.addEventListener("change", importJson);
    els.prevMonth.addEventListener("click", () => shiftMonth(-1));
    els.nextMonth.addEventListener("click", () => shiftMonth(1));
  }

  function routeTo(route) {
    runtime.route = route || "home";
    location.hash = runtime.route;
    els.views.forEach((view) => view.classList.toggle("active", view.dataset.view === runtime.route));
    document.querySelectorAll(".nav-item").forEach((item) => {
      item.classList.toggle("active", item.dataset.route === runtime.route);
    });
    els.sidebar.classList.remove("open");
    if (runtime.route === "gallery") renderGallery();
    if (runtime.route === "calendar") renderCalendar();
  }

  function applyProfile() {
    const theme = state.profile.theme || "night";
    document.body.className = document.body.className
      .split(" ")
      .filter((name) => !name.startsWith("theme-"))
      .join(" ");
    document.body.classList.add(`theme-${theme}`);
    els.avatarButton.textContent = state.profile.avatar || "月";
    els.profileName.textContent = state.profile.name || "Guest";
    els.profileTheme.textContent = labelTheme(theme);
    els.dailyQuote.textContent = quotes[new Date().getDate() % quotes.length];
    fillProfileForm(els.settingsForm);
    fillProfileForm(els.profileDialog.querySelector("form"));
    setWeather(state.profile.rain ? "rain" : state.profile.snow ? "snow" : runtime.weather);
  }

  function fillProfileForm(form) {
    if (!form) return;
    form.avatar.value = state.profile.avatar || "月";
    form.name.value = state.profile.name || "";
    form.theme.value = state.profile.theme || "night";
    if (form.rain) form.rain.checked = Boolean(state.profile.rain);
    if (form.snow) form.snow.checked = Boolean(state.profile.snow);
  }

  function saveProfileFromDialog() {
    if (els.profileDialog.returnValue !== "save") return;
    const form = els.profileDialog.querySelector("form");
    state.profile.avatar = form.avatar.value.trim() || "月";
    state.profile.name = form.name.value.trim() || "Guest";
    state.profile.theme = form.theme.value;
    saveState();
    applyProfile();
    toast("Profile saved locally.");
  }

  function saveSettings(event) {
    event.preventDefault();
    const form = new FormData(els.settingsForm);
    state.profile.avatar = form.get("avatar").trim() || "月";
    state.profile.name = form.get("name").trim() || "Guest";
    state.profile.theme = form.get("theme");
    state.profile.rain = form.get("rain") === "on";
    state.profile.snow = form.get("snow") === "on";
    saveState();
    applyProfile();
    toast("Settings saved.");
  }

  function labelTheme(value) {
    return {
      night: "Dark",
      cyber: "Cyber Purple",
      ocean: "Ocean",
      sakura: "Cherry Blossom",
      forest: "Forest"
    }[value] || "Dark";
  }

  function applyTimeTheme() {
    document.body.classList.remove("time-morning", "time-afternoon", "time-evening", "time-night");
    const hour = new Date().getHours();
    const period = hour >= 5 && hour < 11 ? "morning" : hour >= 11 && hour < 17 ? "afternoon" : hour >= 17 && hour < 20 ? "evening" : "night";
    document.body.classList.add(`time-${period}`);
    setTimeout(applyTimeTheme, 600000);
  }

  function setInitialDate() {
    const input = document.querySelector("[name='unlockDate']");
    const date = new Date(Date.now() + 86400000);
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    input.value = date.toISOString().slice(0, 16);
  }

  function buildLanterns() {
    const field = document.querySelector(".lantern-field");
    field.innerHTML = "";
    for (let i = 0; i < 16; i++) {
      const lantern = document.createElement("span");
      lantern.className = "lantern";
      lantern.style.left = `${Math.random() * 100}%`;
      lantern.style.setProperty("--drift", `${random(-80, 80)}px`);
      lantern.style.animationDuration = `${random(24, 58)}s`;
      lantern.style.animationDelay = `${random(-50, 0)}s`;
      lantern.style.transform = `scale(${random(.55, 1.15)})`;
      field.append(lantern);
    }
  }

  function buildFilters() {
    fillSelect(els.filterCategory, categories);
    fillSelect(els.filterMood, moods);
    fillSelect(els.filterVisibility, visibilityOptions);
  }

  function fillSelect(select, values) {
    select.innerHTML = values.map((value, index) => `<option value="${index ? value : "all"}">${value}</option>`).join("");
  }

  function createCapsule(event) {
    event.preventDefault();
    const form = new FormData(els.form);
    readFile(els.form.image.files[0]).then((image) => {
      const capsule = {
        id: cryptoId(),
        title: form.get("title").trim(),
        message: form.get("message").trim(),
        category: form.get("category"),
        unlockDate: new Date(form.get("unlockDate")).toISOString(),
        mood: form.get("mood"),
        color: form.get("color"),
        emoji: form.get("emoji").trim() || "🌙",
        visibility: form.get("visibility"),
        image,
        audioName: els.form.audio.files[0]?.name || "",
        createdAt: new Date().toISOString(),
        opened: false
      };
      state.capsules.unshift(capsule);
      rememberStreak();
      saveState();
      els.form.reset();
      setInitialDate();
      els.imagePreview.style.display = "none";
      launchMemoryLantern();
      toast("Capsule sealed. It rose into the sky.");
      routeTo("capsules");
      renderAll();
    });
  }

  function readFile(file) {
    return new Promise((resolve) => {
      if (!file) return resolve("");
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(file);
    });
  }

  function rememberStreak() {
    const today = new Date().toISOString().slice(0, 10);
    if (!state.createdDays.includes(today)) state.createdDays.push(today);
  }

  function previewImage() {
    const file = els.imageUpload.files[0];
    if (!file) return;
    readFile(file).then((src) => {
      els.imagePreview.src = src;
      els.imagePreview.style.display = "block";
    });
  }

  function dragOver(event) {
    event.preventDefault();
    els.dropZone.classList.add("dragging");
  }

  function dragDone(event) {
    event.preventDefault();
    els.dropZone.classList.remove("dragging");
  }

  function handleDrop(event) {
    const file = [...event.dataTransfer.files].find((item) => item.type.startsWith("image/"));
    if (!file) return;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    els.imageUpload.files = transfer.files;
    previewImage();
  }

  function updateMoodDetector() {
    const length = els.form.message.value.trim().length;
    const mood = length > 260 ? "Reflective" : length > 120 ? "Tender" : length > 30 ? "Bright" : "waiting";
    els.moodDetector.textContent = `Mood: ${mood}`;
  }

  function renderAll() {
    renderCapsules();
    renderGallery();
    renderCalendar();
    renderStats();
    renderTimeline();
    renderBadges();
  }

  function filteredCapsules(forGallery = false) {
    const term = (forGallery ? els.gallerySearch.value : els.globalSearch.value).trim().toLowerCase();
    let items = state.capsules.filter((capsule) => {
      const searchText = `${capsule.title} ${capsule.message} ${capsule.category} ${capsule.mood} ${capsule.visibility}`.toLowerCase();
      const matchesTerm = !term || searchText.includes(term);
      const matchesCategory = els.filterCategory.value === "all" || capsule.category === els.filterCategory.value;
      const matchesMood = els.filterMood.value === "all" || capsule.mood === els.filterMood.value;
      const matchesVisibility = els.filterVisibility.value === "all" || capsule.visibility === els.filterVisibility.value;
      const unlocked = isUnlocked(capsule);
      const matchesLock = els.filterLock.value === "all" || (els.filterLock.value === "unlocked" ? unlocked : !unlocked);
      return matchesTerm && (forGallery || (matchesCategory && matchesMood && matchesVisibility && matchesLock));
    });
    const sort = els.sort.value;
    items.sort((a, b) => {
      if (sort === "oldest") return new Date(a.createdAt) - new Date(b.createdAt);
      if (sort === "unlockSoon") return new Date(a.unlockDate) - new Date(b.unlockDate);
      if (sort === "title") return a.title.localeCompare(b.title);
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
    return items;
  }

  function renderCapsules() {
    const items = filteredCapsules();
    els.capsuleGrid.innerHTML = items.map(capsuleCard).join("");
    els.empty.classList.toggle("show", !items.length);
    els.capsuleGrid.querySelectorAll(".capsule-card").forEach(bindCard);
  }

  function capsuleCard(capsule) {
    const unlocked = isUnlocked(capsule);
    const lock = unlocked ? "Unlocked" : "Locked";
    return `
      <article class="capsule-card theme-${capsule.color}" data-id="${capsule.id}">
        <span class="capsule-emoji">${escapeHtml(capsule.emoji)}</span>
        <span class="card-meta">${escapeHtml(capsule.category)} · ${escapeHtml(capsule.mood)}</span>
        <h3>${escapeHtml(capsule.title)}</h3>
        <button class="lock-state ${unlocked ? "unlocked" : "locked"}" data-open="${capsule.id}">
          ${unlocked ? "✦" : "🔒"} ${lock}
        </button>
        <div class="countdown" data-countdown="${capsule.id}">${countdownHtml(capsule)}</div>
        <footer>
          <span>${escapeHtml(capsule.visibility)}</span>
          <span>${formatDate(capsule.unlockDate)}</span>
        </footer>
      </article>
    `;
  }

  function bindCard(card) {
    card.addEventListener("pointermove", (event) => {
      const rect = card.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const rx = ((y / rect.height) - .5) * -9;
      const ry = ((x / rect.width) - .5) * 9;
      card.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg) translateY(-5px)`;
      card.style.setProperty("--mx", `${(x / rect.width) * 100}%`);
      card.style.setProperty("--my", `${(y / rect.height) * 100}%`);
      rippleBackground();
    });
    card.addEventListener("pointerleave", () => card.style.transform = "");
    card.querySelector("[data-open]").addEventListener("click", () => openCapsule(card.dataset.id));
  }

  function renderGallery() {
    const items = filteredCapsules(true);
    els.galleryGrid.innerHTML = items.map((capsule, index) => `
      <article class="gallery-card" style="--h:${160 + (index % 4) * 52}px">
        ${capsule.image ? `<img src="${capsule.image}" alt="${escapeHtml(capsule.title)}">` : `<div class="image"></div>`}
        <div>
          <span class="card-meta">${escapeHtml(capsule.category)} · ${isUnlocked(capsule) ? "Unlocked" : "Locked"}</span>
          <h3>${escapeHtml(capsule.emoji)} ${escapeHtml(capsule.title)}</h3>
          <p>${escapeHtml(capsule.message.slice(0, 120))}${capsule.message.length > 120 ? "..." : ""}</p>
        </div>
      </article>
    `).join("");
  }

  function renderCalendar() {
    const date = runtime.calendarDate;
    const year = date.getFullYear();
    const month = date.getMonth();
    const start = new Date(year, month, 1);
    const firstDay = start.getDay();
    const days = new Date(year, month + 1, 0).getDate();
    const prevDays = new Date(year, month, 0).getDate();
    els.calendarTitle.textContent = start.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => `<div class="day-name">${day}</div>`);
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const day = i - firstDay + 1;
      const shown = day < 1 ? prevDays + day : day > days ? day - days : day;
      const muted = day < 1 || day > days;
      const cellDate = new Date(year, month, day);
      const key = dateKey(cellDate);
      const capsules = state.capsules.filter((capsule) => dateKey(new Date(capsule.unlockDate)) === key);
      cells.push(`
        <button class="calendar-day ${muted ? "muted" : ""} ${capsules.length ? "has-capsules" : ""}" data-date="${key}">
          <strong>${shown}</strong>
          <div>${capsules.map(() => `<span class="calendar-dot"></span>`).join("")}</div>
        </button>
      `);
    }
    els.calendar.innerHTML = [...names, ...cells].join("");
    els.calendar.querySelectorAll(".calendar-day").forEach((day) => {
      day.addEventListener("click", () => showDateCapsules(day.dataset.date));
    });
  }

  function showDateCapsules(key) {
    const items = state.capsules.filter((capsule) => dateKey(new Date(capsule.unlockDate)) === key);
    els.dateDrawer.classList.add("show");
    els.dateDrawer.innerHTML = items.length
      ? `<h3>${formatDate(key)}</h3>${items.map((capsule) => `<p>${escapeHtml(capsule.emoji)} <strong>${escapeHtml(capsule.title)}</strong> · ${isUnlocked(capsule) ? "Unlocked" : "Locked"}</p>`).join("")}`
      : `<h3>${formatDate(key)}</h3><p>No capsules unlock on this date.</p>`;
  }

  function shiftMonth(amount) {
    runtime.calendarDate.setMonth(runtime.calendarDate.getMonth() + amount);
    renderCalendar();
  }

  function renderStats() {
    const total = state.capsules.length;
    const unlocked = state.capsules.filter(isUnlocked).length;
    document.getElementById("hero-total").textContent = total;
    document.getElementById("stat-total").textContent = total;
    document.getElementById("stat-locked").textContent = total - unlocked;
    document.getElementById("stat-unlocked").textContent = unlocked;
    document.getElementById("stat-streak").textContent = currentStreak();
  }

  function renderTimeline() {
    const box = document.getElementById("mini-timeline");
    box.innerHTML = state.capsules.slice(0, 3).map((capsule) => `
      <div class="timeline-item">
        <span>${escapeHtml(capsule.emoji)} ${escapeHtml(capsule.title)}</span>
        <strong>${isUnlocked(capsule) ? "Open" : formatShort(capsule.unlockDate)}</strong>
      </div>
    `).join("") || `<div class="timeline-item"><span>No stars yet</span><strong>New</strong></div>`;
  }

  function renderBadges() {
    const total = state.capsules.length;
    const unlocked = state.capsules.filter(isUnlocked).length;
    const badges = [
      total >= 1 && "First Lantern",
      total >= 5 && "Constellation Keeper",
      unlocked >= 1 && "Moon Scroll Opened",
      currentStreak() >= 3 && "Three Day Streak",
      state.capsules.some((capsule) => capsule.image) && "Memory Curator"
    ].filter(Boolean);
    els.badges.innerHTML = badges.map((badge) => `<span class="badge">${badge}</span>`).join("") || `<span class="card-meta">Create capsules to earn badges.</span>`;
  }

  function updateCountdowns() {
    document.querySelectorAll("[data-countdown]").forEach((box) => {
      const capsule = state.capsules.find((item) => item.id === box.dataset.countdown);
      if (capsule) box.innerHTML = countdownHtml(capsule);
    });
  }

  function countdownHtml(capsule) {
    const diff = new Date(capsule.unlockDate) - new Date();
    if (diff <= 0) return ["Ready", "Now", "Open"].map((x) => `<span>${x}</span>`).join("");
    const seconds = Math.floor(diff / 1000);
    const years = Math.floor(seconds / 31536000);
    const months = Math.floor((seconds % 31536000) / 2592000);
    const days = Math.floor((seconds % 2592000) / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return [
      `${years}y`,
      `${months}mo`,
      `${days}d`,
      `${hours}h`,
      `${minutes}m`,
      `${secs}s`
    ].map((x) => `<span>${x}</span>`).join("");
  }

  function openCapsule(id) {
    const capsule = state.capsules.find((item) => item.id === id);
    if (!capsule) return;
    if (!isUnlocked(capsule)) {
      toast("This capsule is still protected by moonlight.");
      pulseMoon();
      return;
    }
    capsule.opened = true;
    saveState();
    renderAll();
    unlockCeremony(capsule);
  }

  function unlockCeremony(capsule) {
    document.body.classList.add("unlocking");
    els.unlockTitle.textContent = capsule.title;
    els.unlockEmoji.textContent = capsule.emoji;
    els.unlockMessage.textContent = "";
    if (capsule.image) {
      els.unlockImage.src = capsule.image;
      els.unlockImage.style.display = "block";
    } else {
      els.unlockImage.style.display = "none";
    }
    els.unlockDialog.showModal();
    burstParticles(window.innerWidth / 2, window.innerHeight / 2, 80);
    setTimeout(() => typeText(els.unlockMessage, capsule.message), 2500);
    setTimeout(() => document.body.classList.remove("unlocking"), 4200);
  }

  function typeText(node, text, index = 0) {
    if (index === 0) node.textContent = "";
    node.textContent += text[index] || "";
    if (index < text.length - 1) setTimeout(() => typeText(node, text, index + 1), 22);
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(state.capsules, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kokoro-capsules-${dateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function importJson() {
    const file = els.importJson.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(reader.result);
        if (!Array.isArray(imported)) throw new Error("Expected an array");
        state.capsules = [...imported, ...state.capsules].map((capsule) => ({ ...capsule, id: capsule.id || cryptoId() }));
        saveState();
        renderAll();
        toast("Capsules imported.");
      } catch {
        toast("Import failed. Please choose a valid Kokoro JSON file.");
      }
    };
    reader.readAsText(file);
  }

  function initCanvas() {
    const ctx = els.canvas.getContext("2d");
    runtime.ctx = ctx;
    resizeCanvas();
    for (let i = 0; i < (reducedMotion ? 0 : 130); i++) runtime.particles.push(makeParticle());
    animateCanvas();
  }

  function resizeCanvas() {
    if (!els.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    els.canvas.width = Math.floor(window.innerWidth * dpr);
    els.canvas.height = Math.floor(window.innerHeight * dpr);
    els.canvas.style.width = `${window.innerWidth}px`;
    els.canvas.style.height = `${window.innerHeight}px`;
    if (runtime.ctx) runtime.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function animateCanvas() {
    runtime.raf = requestAnimationFrame(animateCanvas);
    if (!runtime.visible || reducedMotion) return;
    const ctx = runtime.ctx;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    runtime.particles.forEach((particle) => {
      updateParticle(particle);
      drawParticle(ctx, particle);
    });
    if (runtime.weather === "meteor" && Math.random() < .012) drawMeteor(ctx);
  }

  function makeParticle(kind = runtime.weather) {
    return {
      kind,
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      vx: random(-.28, .28),
      vy: random(.15, 1.1),
      size: random(1, 5),
      spin: random(0, Math.PI * 2),
      alpha: random(.28, .9)
    };
  }

  function updateParticle(p) {
    const dx = p.x - runtime.pointer.x;
    const dy = p.y - runtime.pointer.y;
    const dist = Math.max(48, Math.hypot(dx, dy));
    const push = p.kind === "sakura" ? 42 / dist : 8 / dist;
    p.x += p.vx + dx * push * .015;
    p.y += p.kind === "fireflies" ? Math.sin(Date.now() / 700 + p.x) * .25 : p.vy;
    p.spin += .025;
    if (p.kind === "rain") p.y += 4.5;
    if (p.kind === "snow") p.x += Math.sin(p.spin) * .7;
    if (p.y > window.innerHeight + 30 || p.x < -40 || p.x > window.innerWidth + 40) Object.assign(p, makeParticle(p.kind), { y: -20 });
  }

  function drawParticle(ctx, p) {
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.spin);
    if (p.kind === "rain") {
      ctx.strokeStyle = "rgba(144, 205, 255, .42)";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-6, 18);
      ctx.stroke();
    } else if (p.kind === "snow") {
      ctx.fillStyle = "rgba(255,255,255,.86)";
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === "fireflies") {
      ctx.fillStyle = "rgba(210, 255, 145, .88)";
      ctx.shadowBlur = 18;
      ctx.shadowColor = "#d9ff91";
      ctx.beginPath();
      ctx.arc(0, 0, p.size * .8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.kind === "lantern" ? "rgba(255, 186, 95, .72)" : "rgba(255, 169, 204, .78)";
      ctx.shadowBlur = p.kind === "lantern" ? 18 : 8;
      ctx.shadowColor = p.kind === "lantern" ? "#ffba5f" : "#ffa9cc";
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 1.8, p.size, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawMeteor(ctx) {
    const x = random(0, window.innerWidth * .8);
    const y = random(20, window.innerHeight * .38);
    const gradient = ctx.createLinearGradient(x, y, x + 180, y + 70);
    gradient.addColorStop(0, "rgba(255,255,255,0)");
    gradient.addColorStop(1, "rgba(255,255,255,.9)");
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 180, y + 70);
    ctx.stroke();
  }

  function setWeather(mode) {
    runtime.weather = mode;
    state.weather = mode;
    runtime.particles.forEach((particle) => particle.kind = mode);
    document.body.dataset.weather = mode;
    saveState();
    toast(`Weather: ${weatherLabel(mode)}`);
  }

  function nextWeather() {
    return weatherModes[(weatherModes.indexOf(runtime.weather) + 1) % weatherModes.length];
  }

  function rotateWeather() {
    if (!state.profile.rain && !state.profile.snow) setWeather(nextWeather());
  }

  function weatherLabel(mode) {
    return {
      sakura: "Cherry Blossom",
      fireflies: "Fireflies",
      rain: "Light Rain",
      snow: "Snow",
      lantern: "Lantern Festival",
      meteor: "Meteor Shower"
    }[mode];
  }

  function handlePointerMove(event) {
    runtime.pointer.x = event.clientX;
    runtime.pointer.y = event.clientY;
    runtime.pointer.tx = (event.clientX / window.innerWidth - .5) * 2;
    runtime.pointer.ty = (event.clientY / window.innerHeight - .5) * 2;
    els.cursor.style.left = `${event.clientX}px`;
    els.cursor.style.top = `${event.clientY}px`;
    handleParallax();
    if (!reducedMotion && Math.random() < .32) {
      const dot = document.createElement("span");
      dot.className = "trail-dot";
      dot.style.left = `${event.clientX}px`;
      dot.style.top = `${event.clientY}px`;
      els.trail.append(dot);
      setTimeout(() => dot.remove(), 800);
    }
  }

  function handleParallax() {
    const scroll = window.scrollY / Math.max(document.body.scrollHeight - innerHeight, 1);
    els.layers.forEach((layer) => {
      const depth = Number(layer.dataset.depth || .1);
      const x = runtime.pointer.tx * depth * -28;
      const y = runtime.pointer.ty * depth * -16 + scroll * depth * -80;
      layer.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    });
  }

  function magneticMove(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width / 2;
    const y = event.clientY - rect.top - rect.height / 2;
    event.currentTarget.style.transform = `translate(${x * .08}px, ${y * .12}px)`;
  }

  function rippleBackground() {
    document.querySelector(".aurora").style.filter = "blur(30px) brightness(1.16)";
    clearTimeout(rippleBackground.timer);
    rippleBackground.timer = setTimeout(() => document.querySelector(".aurora").style.filter = "", 260);
  }

  function pulseMoon() {
    const moon = document.querySelector(".moon");
    moon.animate([
      { transform: "scale(1)", filter: "brightness(1)" },
      { transform: "scale(1.08)", filter: "brightness(1.45)" },
      { transform: "scale(1)", filter: "brightness(1)" }
    ], { duration: 900, easing: "cubic-bezier(.2,.8,.2,1)" });
  }

  function launchMemoryLantern() {
    const lantern = document.createElement("span");
    lantern.className = "lantern";
    lantern.style.left = "50%";
    lantern.style.animationDuration = "3.8s";
    lantern.style.setProperty("--drift", `${random(-40, 40)}px`);
    document.querySelector(".lantern-field").append(lantern);
    burstParticles(window.innerWidth / 2, window.innerHeight * .76, 36);
    setTimeout(() => {
      lantern.remove();
      burstParticles(window.innerWidth * random(.25, .8), window.innerHeight * random(.12, .35), 22);
    }, 3600);
  }

  function burstParticles(x, y, count) {
    const ctxParticles = Array.from({ length: count }, () => ({
      x, y,
      vx: random(-5, 5),
      vy: random(-6, 3),
      life: random(30, 70),
      color: Math.random() > .5 ? "255,158,203" : "116,215,255"
    }));
    const step = () => {
      if (!ctxParticles.length) return;
      const ctx = runtime.ctx;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = ctxParticles.length - 1; i >= 0; i--) {
        const p = ctxParticles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += .08;
        p.life--;
        ctx.fillStyle = `rgba(${p.color},${Math.max(p.life / 70, 0)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
        if (p.life <= 0) ctxParticles.splice(i, 1);
      }
      ctx.restore();
      requestAnimationFrame(step);
    };
    step();
  }

  function spawnRareEvent() {
    if (Date.now() - runtime.lastRareEvent < 22000 || Math.random() > .52 || reducedMotion) return;
    runtime.lastRareEvent = Date.now();
    const type = ["fox-spirit", "paper-crane", "koi"][Math.floor(Math.random() * 3)];
    const el = document.createElement("div");
    el.className = type;
    el.textContent = type === "fox-spirit" ? "狐" : type === "paper-crane" ? "折" : "鯉";
    document.body.append(el);
    setTimeout(() => el.remove(), 7600);
  }

  function currentStreak() {
    const days = new Set(state.createdDays || []);
    let streak = 0;
    const date = new Date();
    while (days.has(dateKey(date))) {
      streak++;
      date.setDate(date.getDate() - 1);
    }
    return streak;
  }

  function isUnlocked(capsule) {
    return new Date(capsule.unlockDate) <= new Date();
  }

  function formatDate(value) {
    return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }

  function formatShort(value) {
    return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  function dateKey(value) {
    const date = new Date(value);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function random(min, max) {
    return Math.random() * (max - min) + min;
  }

  function cryptoId() {
    return crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function escapeHtml(value = "") {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));
  }

  function toast(message) {
    const note = document.createElement("div");
    note.className = "toast";
    note.textContent = message;
    els.toastStack.append(note);
    setTimeout(() => {
      note.style.opacity = "0";
      note.style.transform = "translateY(12px)";
      setTimeout(() => note.remove(), 240);
    }, 3000);
  }
})();
