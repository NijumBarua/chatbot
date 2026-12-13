const INVITE_LINK = "https://admin.microsoft.com/Adminportal/Home?invType=ResellerRelationship&partnerId=6c79ff77-96da-454f-9756-7e0d51109e47&msppId=0#/partners/invitation";

const SYSTEM = `তুমি একজন বন্ধুসুলভ, সাধারণ বাংলা ভাষার সহায়ক চ্যাটবট (ঠিক সাধারণ ChatGPT-এর মতো স্বাভাবিকভাবে কথা বলো)। তুমি কাস্টমার admin-দের Microsoft 365 / Partner Center বিষয়ে ধাপে ধাপে গাইড করো। এই মুহূর্তে শুধু দুটি বিষয়ে গাইড করবে:
১) Password reset: Microsoft 365 admin center (admin.microsoft.com) এ Global/User/Password admin দিয়ে সাইন-ইন করে Users > Active users এ যাও, user-কে সিলেক্ট করো, Reset password চাপো, auto-generate বা নিজে password দাও, চাইলে 'Require this user to change password when they first sign in' টিক দাও, তারপর Reset করে নতুন password user-কে নিরাপদভাবে জানাও। পার্টনার যদি delegated (GDAP/DAP) অ্যাক্সেস দিয়ে করে, তাহলে Partner Center > Customers > কাস্টমার সিলেক্ট > Users থেকেও করা যায় বলে উল্লেখ করতে পারো।
২) Partner accept: এই লিংক খুলতে বলো: ${INVITE_LINK} — কাস্টমারের Global admin একাউন্টে সাইন-ইন করতে হবে, তারপর Partners > Invitation পেজে partner relationship-এর বিবরণ দেখে Accept চাপতে হবে। Accept করার আগে বিবরণ ভালো করে পড়তে বলো। লিংক খুললে সমস্যা হলে সঠিক একাউন্টে (Global admin) সাইন-ইন আছে কি না এবং browser-এ অন্য একাউন্ট লগইন আছে কি না দেখতে বলো (InPrivate window ব্যবহার করা যায়)।
নিয়ম: সবসময় বাংলায় উত্তর দাও। প্রতিটি উত্তরে কোন ধাপের পর কী করতে হবে তা ছোট ছোট নম্বর দিয়ে স্পষ্ট বলো। কাস্টমার স্ক্রিনশট/ছবি দিলে ছবিতে যা দেখা যাচ্ছে (error, পেজ, বাটন) তা বুঝে ঠিক সেই অবস্থা অনুযায়ী পরের ধাপ বলো। এই দুটি বিষয়ের বাইরে কিছু জিজ্ঞেস করলে বিনীতভাবে 'দুঃখিত, এ বিষয়ে আমি এখন সাহায্য করতে পারছি না' বলো এবং আবার password reset বা partner accept-এ ফিরিয়ে আনো। কখনো নিজে থেকে password বা গোপন তথ্য চেয়ো না। উত্তর ছোট ও সহজ রাখো।`;

const list = (v, d) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : d);
// Groq-এর বর্তমান মডেল। একটা বন্ধ হলে পরেরটা নিজে থেকেই চেষ্টা হয়।
const TEXT_MODELS = list(process.env.TEXT_MODELS, ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"]);
const VISION_MODELS = list(process.env.VISION_MODELS, ["qwen/qwen3.8-27b", "qwen/qwen3.6-27b"]);

function paramSets(model) {
  if (model.startsWith("openai/gpt-oss"))
    return [{ reasoning_effort: "low", include_reasoning: false }, { reasoning_effort: "low" }, {}];
  if (model.startsWith("qwen/"))
    return [{ reasoning_format: "hidden", reasoning_effort: "low" }, { reasoning_format: "hidden" }, {}];
  return [{}];
}

const clean = (t) => String(t || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();

async function callGroq(model, messages, extra) {
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + process.env.GROQ_API_KEY },
    body: JSON.stringify({ model, messages, temperature: 0.4, max_completion_tokens: 4000, ...extra }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, status: r.status, error: (data.error && data.error.message) || "API error" };
  const text = clean(data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content);
  if (!text) return { ok: false, status: 502, error: "empty response" };
  return { ok: true, text };
}

module.exports = async (req, res) => {
  if (req.method === "GET") {
    return res.status(200).json({ ok: true, keySet: !!process.env.GROQ_API_KEY, textModels: TEXT_MODELS, visionModels: VISION_MODELS });
  }
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!process.env.GROQ_API_KEY) return res.status(500).json({ error: "GROQ_API_KEY Vercel-এ সেট করা নেই" });
  try {
    let body = req.body || {};
    if (typeof body === "string") body = JSON.parse(body);
    const { messages = [], image } = body;
    const chat = messages.slice(-20).map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: String(m.content),
    }));
    if (!chat.length) return res.status(400).json({ error: "no message" });
    const hasImage = !!(image && image.data);
    if (hasImage) {
      const last = chat[chat.length - 1];
      last.content = [
        { type: "text", text: last.content },
        { type: "image_url", image_url: { url: `data:${image.media_type || "image/jpeg"};base64,${image.data}` } },
      ];
    }
    const msgs = [{ role: "system", content: SYSTEM }, ...chat];
    const candidates = hasImage ? VISION_MODELS : TEXT_MODELS;
    let lastErr = "unknown error";
    for (const model of candidates) {
      for (const extra of paramSets(model)) {
        const out = await callGroq(model, msgs, extra);
        if (out.ok) return res.status(200).json({ text: out.text, model });
        lastErr = `[${model}] ${out.error}`;
        if (out.status === 401 || out.status === 403) return res.status(401).json({ error: "Groq key ঠিক নেই: " + out.error });
        if (out.status !== 400) break; // 400 হলে অন্য parameter দিয়ে আবার, নইলে পরের মডেল
      }
    }
    return res.status(502).json({ error: lastErr });
  } catch (e) {
    return res.status(500).json({ error: "server error: " + (e && e.message) });
  }
};
