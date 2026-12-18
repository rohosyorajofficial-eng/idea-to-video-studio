"use strict";

const $ = (selector) => document.querySelector(selector);
const ideaInput = $("#idea");
const apiKeyInput = $("#api-key");
const generateButton = $("#generate");
const sampleButton = $("#sample");
const statusElement = $("#status");
const workspace = $("#workspace");
const scenesContainer = $("#scenes");
const state = { title: "", idea: "", language: "বাংলা", format: "short", scenes: [] };

function setStatus(message, kind = "") {
  statusElement.textContent = message;
  statusElement.className = `status ${kind}`.trim();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function getSettings() {
  return {
    idea: ideaInput.value.trim(),
    language: $("#language").value,
    format: $("#format").value,
    duration: Number($("#duration").value),
    style: $("#style").value
  };
}

function makePrompt(settings) {
  const sceneCount = settings.duration <= 60 ? 5 : settings.duration <= 180 ? 8 : 12;
  const formatDescription = settings.format === "short"
    ? "vertical 9:16 short-form video"
    : "horizontal 16:9 YouTube video";
  return `Create a clear video plan in ${settings.language}. Return ONLY valid JSON, with this exact shape:
{"title":"string","scenes":[{"narration":"string","visualPrompt":"string","durationSeconds":number}]}

Topic: ${settings.idea}
Style: ${settings.style}
Target length: about ${settings.duration} seconds
Format: ${formatDescription}
Make exactly ${sceneCount} scenes. The narration across scenes should form a complete script, have a strong opening and a concise ending, and fit the target length. Keep visualPrompt practical and specific for sourcing or creating a visual. Do not invent statistics or present uncertain claims as facts. Use plain strings; do not include markdown fences.`;
}

function parsePlan(payload) {
  const text = payload?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join("")
    .trim();
  if (!text) throw new Error("AI কোনো পরিকল্পনা ফেরত দেয়নি।");

  const jsonText = text.startsWith("{") ? text : text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  if (!jsonText || jsonText === text && !text.startsWith("{")) {
    throw new Error("AI-এর উত্তরটি JSON পরিকল্পনা হিসেবে পড়া যায়নি। আবার চেষ্টা করুন।");
  }
  let plan;
  try {
    plan = JSON.parse(jsonText);
  } catch {
    throw new Error("AI-এর উত্তরটি সঠিক ফরম্যাটে আসেনি। আবার চেষ্টা করুন।");
  }
  if (typeof plan.title !== "string" || !Array.isArray(plan.scenes) || plan.scenes.length === 0) {
    throw new Error("AI-এর পরিকল্পনায় শিরোনাম বা দৃশ্য নেই। আবার চেষ্টা করুন।");
  }
  const scenes = plan.scenes.map((scene) => ({
    narration: String(scene.narration || "").trim(),
    visualPrompt: String(scene.visualPrompt || "").trim(),
    durationSeconds: Math.max(1, Math.round(Number(scene.durationSeconds) || 8))
  })).filter((scene) => scene.narration || scene.visualPrompt);
  if (scenes.length === 0) throw new Error("AI কোনো ব্যবহারযোগ্য দৃশ্য তৈরি করেনি।");
  return { title: plan.title.trim(), scenes };
}

async function generatePlan() {
  const settings = getSettings();
  const apiKey = apiKeyInput.value.trim();
  if (!settings.idea) {
    ideaInput.focus();
    setStatus("আগে ভিডিওর আইডিয়াটি লিখুন।", "error");
    return;
  }
  if (!apiKey) {
    $("#api-settings").open = true;
    apiKeyInput.focus();
    setStatus("AI দিয়ে তৈরি করতে নিজের Gemini API key দিন। নমুনা দেখতে “নমুনা দেখুন” চাপুন।", "error");
    return;
  }

  generateButton.disabled = true;
  sampleButton.disabled = true;
  setStatus("স্ক্রিপ্ট ও দৃশ্য তৈরি হচ্ছে…");
  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: makePrompt(settings) }] }],
          generationConfig: { responseMimeType: "application/json" }
        })
      }
    );
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const providerMessage = payload?.error?.message;
      throw new Error(providerMessage || `AI সেবায় সমস্যা হয়েছে (HTTP ${response.status})।`);
    }
    const plan = parsePlan(payload);
    renderPlan(plan, settings);
    setStatus("পরিকল্পনা তৈরি হয়েছে। চাইলে দৃশ্যগুলো সম্পাদনা করুন।", "success");
  } catch (error) {
    setStatus(error instanceof TypeError
      ? "AI সেবায় সংযোগ করা যায়নি। ইন্টারনেট ও API key পরীক্ষা করে আবার চেষ্টা করুন।"
      : error.message, "error");
  } finally {
    generateButton.disabled = false;
    sampleButton.disabled = false;
  }
}

function loadSample() {
  const settings = getSettings();
  const topic = ideaInput.value.trim() || "রাতের আকাশের আশ্চর্য";
  const sample = {
    title: `${topic}: জানতেন কি?`,
    scenes: [
      { narration: `রাতের আকাশের দিকে তাকালে মনে হয়, সব তারা একই রকম। কিন্তু প্রতিটি আলো লুকিয়ে রাখে আলাদা এক গল্প।`, visualPrompt: "তারাভরা রাতের আকাশ, ধীরে ধীরে জুম ইন", durationSeconds: 9 },
      { narration: `কিছু তারা আমাদের সূর্যের মতোই নক্ষত্র—তবে তারা এত দূরে যে তাদের আলো আমাদের কাছে পৌঁছাতে বহু সময় লাগে।`, visualPrompt: "সূর্য ও দূরের নক্ষত্রের তুলনামূলক অ্যানিমেশন", durationSeconds: 10 },
      { narration: `আকাশে যে নক্ষত্রমণ্ডল দেখি, তারকারা আসলে একে অপরের খুব কাছে নাও থাকতে পারে। পৃথিবী থেকে দেখলে শুধু একই নকশায় মনে হয়।`, visualPrompt: "নক্ষত্রমণ্ডলের রেখা; পরে গভীরতার ভিন্নতা দেখানো", durationSeconds: 12 },
      { narration: `আর আকাশের রং ও দৃশ্য বদলে যায় জায়গা, ঋতু এবং আলোর দূষণের ওপর। অন্ধকার জায়গায় তাই আরও বেশি তারা দেখা যায়।`, visualPrompt: "শহরের আলো থেকে অন্ধকার গ্রামীণ আকাশে কাট", durationSeconds: 11 },
      { narration: `পরের বার রাতের আকাশ দেখলে ভাবুন—ওই ক্ষুদ্র আলোগুলোর প্রতিটিই হয়তো এক বিশাল নক্ষত্র। এমন আরও গল্পের জন্য সঙ্গে থাকুন।`, visualPrompt: "আকাশের দিকে তাকানো মানুষ; শেষে চ্যানেলের নামের জায়গা", durationSeconds: 10 }
    ]
  };
  renderPlan(sample, settings);
  setStatus("নমুনা পরিকল্পনা দেখানো হয়েছে—AI ব্যবহার করা হয়নি।", "success");
}

function renderPlan(plan, settings) {
  state.title = plan.title;
  state.idea = settings.idea || "রাতের আকাশের আশ্চর্য";
  state.language = settings.language;
  state.format = settings.format;
  state.scenes = plan.scenes.map((scene) => ({ ...scene }));
  $("#video-title").value = state.title;
  $("#format-chip").textContent = settings.format === "short" ? "9:16 · Shorts / Reels" : "16:9 · YouTube";
  scenesContainer.innerHTML = state.scenes.map((scene, index) => `
    <article class="scene-card">
      <div class="scene-top">
        <div class="scene-number"><span>${String(index + 1).padStart(2, "0")}</span> দৃশ্য ${index + 1}</div>
        <span class="scene-duration">প্রায় ${scene.durationSeconds} সেকেন্ড</span>
      </div>
      <div class="scene-body">
        <div>
          <label class="field-label" for="narration-${index}">ভয়েস / স্ক্রিপ্ট</label>
          <textarea id="narration-${index}" data-scene="${index}" data-field="narration" rows="3">${escapeHtml(scene.narration)}</textarea>
        </div>
        <div>
          <label class="field-label" for="visual-${index}">দৃশ্যের ভিজ্যুয়াল নির্দেশনা</label>
          <textarea id="visual-${index}" data-scene="${index}" data-field="visualPrompt" rows="3">${escapeHtml(scene.visualPrompt)}</textarea>
        </div>
      </div>
    </article>
  `).join("");
  workspace.classList.remove("hidden");
  workspace.scrollIntoView({ behavior: "smooth", block: "start" });
}

function syncSceneEdits(event) {
  const target = event.target;
  const sceneIndex = Number(target.dataset.scene);
  const field = target.dataset.field;
  if (!Number.isInteger(sceneIndex) || !field || !state.scenes[sceneIndex]) return;
  state.scenes[sceneIndex][field] = target.value;
}

function speakScript() {
  if (!("speechSynthesis" in window)) {
    setStatus("এই ব্রাউজারে ভয়েস প্রিভিউ সমর্থিত নয়।", "error");
    return;
  }
  const text = state.scenes.map((scene) => scene.narration).filter(Boolean).join(" ");
  if (!text) {
    setStatus("শোনার মতো স্ক্রিপ্ট নেই।", "error");
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const languageMap = { বাংলা: "bn-BD", English: "en-US", "हिन्दी": "hi-IN" };
  utterance.lang = languageMap[state.language] || "bn-BD";
  utterance.rate = 0.94;
  utterance.onerror = () => setStatus("ভয়েস প্রিভিউ চালানো যায়নি। ব্রাউজারের ভয়েস সুবিধা পরীক্ষা করুন।", "error");
  window.speechSynthesis.speak(utterance);
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function slugify(value) {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 48) || "video-plan";
}

function downloadScript() {
  if (!state.scenes.length) return;
  const lines = [
    state.title,
    `ফরম্যাট: ${state.format === "short" ? "9:16 Shorts / Reels" : "16:9 YouTube"}`,
    "",
    ...state.scenes.flatMap((scene, index) => [
      `দৃশ্য ${index + 1} · ${scene.durationSeconds} সেকেন্ড`,
      `ভয়েস: ${scene.narration}`,
      `ভিজ্যুয়াল: ${scene.visualPrompt}`,
      ""
    ])
  ];
  downloadFile(`${slugify(state.title)}-script.txt`, lines.join("\n"), "text/plain;charset=utf-8");
}

function downloadPlan() {
  if (!state.scenes.length) return;
  const plan = {
    title: $("#video-title").value.trim() || state.title,
    idea: state.idea,
    language: state.language,
    format: state.format === "short" ? "9:16" : "16:9",
    scenes: state.scenes
  };
  downloadFile(`${slugify(plan.title)}-storyboard.json`, JSON.stringify(plan, null, 2), "application/json;charset=utf-8");
}

generateButton.addEventListener("click", generatePlan);
sampleButton.addEventListener("click", loadSample);
scenesContainer.addEventListener("input", syncSceneEdits);
$("#play-all").addEventListener("click", speakScript);
$("#download-script").addEventListener("click", downloadScript);
$("#download-plan").addEventListener("click", downloadPlan);

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      setStatus("অফলাইন মোড চালু করা যায়নি; অনলাইনে অ্যাপটি ব্যবহার করতে পারবেন।");
    });
  });
}
