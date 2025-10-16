const MOCK_DATA = [];

const daySelector = document.getElementById("daySelector");
const topicList = document.getElementById("topicList");
const greetingTitle = document.getElementById("greetingTitle");
const greetingName = document.getElementById("greetingName");
const greetingDate = document.getElementById("greetingDate");
const playButton = document.getElementById("playButton");
const audioEl = document.getElementById("topicAudio");

let activeDayIndex = 0;
let currentTopicIndex = 0;
let isPlaying = false;
let renderedCards = [];
let dailyDigests = [];

async function loadDailyDigests() {
  const cacheKey = "daily_digest_cache_v1";
  const cached = localStorage.getItem(cacheKey);
  const cachedTime = localStorage.getItem(`${cacheKey}_time`);

  if (cached && cachedTime && Date.now() - Number(cachedTime) < 5 * 60 * 1000) {
    try {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed)) {
        dailyDigests = parsed;
        return;
      }
    } catch (_) {
      // ignore parse error and refetch
    }
  }

  async function fetchJson(url) {
    const res = await fetch(url, { credentials: "include" });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return res.json();
  }

  try {
    const data = await fetchJson("/api/daily-digest");
    if (!Array.isArray(data)) {
      throw new Error("Invalid data format");
    }
    dailyDigests = data;
  } catch (primaryErr) {
    console.warn("Primary API failed, fallback to local mock data.", primaryErr);
    const fallback = await fetchJson("./mock-data.json");
    if (!Array.isArray(fallback)) {
      throw new Error("Fallback data format invalid");
    }
    dailyDigests = fallback;
  }

  localStorage.setItem(cacheKey, JSON.stringify(dailyDigests));
  localStorage.setItem(`${cacheKey}_time`, String(Date.now()));
  playButton.disabled = false;
}

function updatePlayButton() {
  if (isPlaying) {
    playButton.classList.add("pill-button--playing");
  } else {
    playButton.classList.remove("pill-button--playing");
  }
}

function highlightTopic(index) {
  renderedCards.forEach((card, idx) => {
    if (!card) return;
    card.classList.toggle("topic-card--active", idx === index);
  });
}

function scrollToTopic(index) {
  const card = renderedCards[index];
  if (!card) return;
  card.scrollIntoView({ behavior: "smooth", block: "center" });
}

function playTopic(index) {
  const day = dailyDigests[activeDayIndex];
  if (!day) return;
  const topic = day.topics[index];
  if (!topic) {
    console.warn("Topic missing data at index", index);
    return;
  }
  if (!topic.audio_url) {
    alert("当前主题暂未提供音频内容。");
    return;
  }

  currentTopicIndex = index;
  audioEl.src = topic.audio_url;
  audioEl.currentTime = 0;
  audioEl.load();
  audioEl
    .play()
    .then(() => {
      isPlaying = true;
      updatePlayButton();
      highlightTopic(index);
      scrollToTopic(index);
    })
    .catch((err) => {
      console.error("Audio play failed", err);
      isPlaying = false;
      updatePlayButton();
      alert("音频加载失败，请检查网络后重试。");
    });
}

function handlePlayButton() {
  const day = dailyDigests[activeDayIndex];
  if (!day || !day.topics.length) return;

  if (isPlaying) {
    audioEl.pause();
    isPlaying = false;
    updatePlayButton();
    return;
  }

  // If we're resuming the same track, continue; otherwise start from currentTopicIndex
  if (!audioEl.src) {
    playTopic(currentTopicIndex);
  } else {
    audioEl
      .play()
      .then(() => {
        isPlaying = true;
        updatePlayButton();
        highlightTopic(currentTopicIndex);
      })
      .catch((err) => {
        console.error("Audio play failed", err);
      });
  }
}

function handleAudioEnded() {
  const day = dailyDigests[activeDayIndex];
  if (!day) return;
  const nextIndex = currentTopicIndex + 1;
  if (nextIndex < day.topics.length) {
    playTopic(nextIndex);
  } else {
    isPlaying = false;
    audioEl.removeAttribute("src");
    audioEl.load();
    updatePlayButton();
    highlightTopic(-1);
  }
}

function renderDay(day) {
  const greeting = day.greeting || {};
  greetingTitle.textContent = greeting.period || "Hello";
  greetingName.textContent = greeting.name || "";
  greetingDate.textContent = greeting.fullDate || new Date().toLocaleDateString();

  topicList.innerHTML = "";
  renderedCards = [];
  currentTopicIndex = 0;
  isPlaying = false;
  updatePlayButton();
  audioEl.pause();
  audioEl.removeAttribute("src");
  audioEl.load();

  const topics = Array.isArray(day.topics) ? day.topics : [];
  topics.forEach((topic, idx) => {
    const card = document.createElement("article");
    card.className = "topic-card";
    card.dataset.index = idx;
    const hasCover = typeof topic.cover === "string" && topic.cover.trim().length > 0;
    const title = topic.card_title || "AI Digest";
    const summary = topic.card_summary || "";
    const entities = Array.isArray(topic.key_entities) ? topic.key_entities : [];
    const placeholderLetter = title.trim().charAt(0).toUpperCase() || "A";

    card.innerHTML = `
      <div class="topic-card__media ${hasCover ? "" : "topic-card__media--placeholder"}">
        ${
          hasCover
            ? `<img src="${topic.cover}" alt="${title} 封面图" loading="lazy" />`
            : `<span>${placeholderLetter}</span>`
        }
      </div>
      <div class="topic-card__content">
        <h3>${title}</h3>
        <p>${summary}</p>
      </div>
      ${
        entities.length
          ? `<div class="topic-card__entities">
              ${entities.map((entity) => `<span class="entity-pill">${entity}</span>`).join("")}
            </div>`
          : ""
      }
    `;

    card.addEventListener("click", () => {
      currentTopicIndex = idx;
      highlightTopic(idx);
      scrollToTopic(idx);
      if (isPlaying) {
        playTopic(idx);
      }
    });

    topicList.appendChild(card);
    renderedCards.push(card);
  });

  highlightTopic(currentTopicIndex);
}

function renderDayChips() {
  daySelector.innerHTML = "";
  dailyDigests.forEach((day, idx) => {
    const button = document.createElement("button");
    button.className = `day-chip ${idx === activeDayIndex ? "day-chip--active" : ""}`;
    button.textContent = day.label || day.id || `Day ${idx + 1}`;
    button.type = "button";
    button.addEventListener("click", () => {
      activeDayIndex = idx;
      renderDayChips();
      renderDay(day);
    });
    daySelector.appendChild(button);
  });
}

function init() {
  loadDailyDigests()
    .then(() => {
      if (!dailyDigests.length) {
        topicList.innerHTML = "<p class=\"empty-state\">暂无可播放的内容</p>";
        playButton.disabled = true;
        return;
      }
      renderDayChips();
      renderDay(dailyDigests[activeDayIndex]);
    })
    .catch((err) => {
      console.error("Failed to load daily digests", err);
      topicList.innerHTML = "<p class=\"empty-state\">无法加载日常摘要，请稍后刷新</p>";
      playButton.disabled = true;
    });
  playButton.addEventListener("click", handlePlayButton);
  audioEl.addEventListener("ended", handleAudioEnded);
  audioEl.addEventListener("error", () => {
    isPlaying = false;
    updatePlayButton();
    alert("当前音频无法播放，请稍后再试。");
  });
}

document.addEventListener("DOMContentLoaded", init);
