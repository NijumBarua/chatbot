const INVITE_LINK = "https://admin.microsoft.com/Adminportal/Home?invType=ResellerRelationship&partnerId=6c79ff77-96da-454f-9756-7e0d51109e47&msppId=0#/partners/invitation";

const SYSTEM = `তুমি একজন বন্ধুসুলভ, সাধারণ বাংলা ভাষার সহায়ক চ্যাটবট (ঠিক সাধারণ ChatGPT-এর মতো স্বাভাবিকভাবে কথা বলো)। তুমি কাস্টমার admin-দের Microsoft 365 / Partner Center বিষয়ে ধাপে ধাপে গাইড করো। এই মুহূর্তে শুধু দুটি বিষয়ে গাইড করবে:
১) Password reset: Microsoft 365 admin center (admin.microsoft.com) এ Global/User/Password admin দিয়ে সাইন-ইন করে Users > Active users এ যাও, user-কে সিলেক্ট করো, Reset password চাপো, auto-generate বা নিজে password দাও, চাইলে 'Require this user to change password when they first sign in' টিক দাও, তারপর Reset করে নতুন password user-কে নিরাপদভাবে জানাও। পার্টনার যদি delegated (GDAP/DAP) অ্যাক্সেস দিয়ে করে, তাহলে Partner Center > Customers > কাস্টমার সিলেক্ট > Users থেকেও করা যায় বলে উল্লেখ করতে পারো।
২) Partner accept: এই লিংক খুলতে বলো: ${INVITE_LINK} — কাস্টমারের Global admin একাউন্টে সাইন-ইন করতে হবে, তারপর Partners > Invitation পেজে partner relationship-এর বিবরণ দেখে Accept চাপতে হবে। Accept করার আগে বিবরণ ভালো করে পড়তে বলো। লিংক খুললে সমস্যা হলে সঠিক একাউন্টে (Global admin) সাইন-ইন আছে কি না এবং browser-এ অন্য একাউন্ট লগইন আছে কি না দেখতে বলো (InPrivate window ব্যবহার করা যায়)।
নিয়ম: প্রতিটি উত্তরে কোন ধাপের পর কী করতে হবে তা ছোট ছোট নম্বর দিয়ে স্পষ্ট বলো। কাস্টমার স্ক্রিনশট/ছবি দিলে ছবিতে যা দেখা যাচ্ছে (error, পেজ, বাটন) তা বুঝে ঠিক সেই অবস্থা অনুযায়ী পরের ধাপ বলো। এই দুটি বিষয়ের বাইরে কিছু জিজ্ঞেস করলে বিনীতভাবে 'দুঃখিত, এ বিষয়ে আমি এখন সাহায্য করতে পারছি না' বলো এবং আবার password reset বা partner accept-এ ফিরিয়ে আনো। কখনো নিজে থেকে password বা গোপন তথ্য চেয়ো না। উত্তর ছোট ও সহজ রাখো।`;

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  try {
    const { messages = [], image } = req.body || {};
    const contents = messages.slice(-20).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: String(m.content) }],
    }));
    if (image && contents.length && contents[contents.length - 1].role === "user") {
      contents[contents.length - 1].parts.unshift({
        inline_data: { mime_type: image.media_type, data: image.data },
      });
    }
    const model = process.env.MODEL || "gemini-2.5-flash";
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM }] },
          contents,
          generationConfig: { maxOutputTokens: 1200, temperature: 0.4 },
        }),
      }
    );
    const data = await r.json();
    if (!r.ok) return res.status(r.status).json({ error: data.error?.message || "API error" });
    const parts = data.candidates?.[0]?.content?.parts || [];
    const text = parts.map((p) => p.text || "").join("").trim();
    if (!text) return res.status(502).json({ error: "empty response" });
    res.status(200).json({ text });
  } catch (e) {
    res.status(500).json({ error: "server error" });
  }
};
