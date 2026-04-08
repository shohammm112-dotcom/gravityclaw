import "dotenv/config";

const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const API_KEY = process.env.GEMINI_API_KEY;

const models = ["gemini-embedding-001", "gemini-embedding-2-preview"];

async function testEmbedding(model) {
  const url = `${BASE_URL}/${model}:embedContent?key=${API_KEY}`;
  console.log(`Testing model: ${model} with 768 dimensions`);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: `models/${model}`,
        content: { parts: [{ text: "Hello world" }] },
        outputDimensionality: 768,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      console.log(`✅ Success for ${model}: Dimension ${data.embedding.values.length}`);
      return true;
    } else {
      const body = await res.text();
      console.log(`❌ Failed for ${model} (${res.status}): ${body}`);
      return false;
    }
  } catch (err) {
    console.log(`❌ Error for ${model}: ${err.message}`);
    return false;
  }
}

for (const model of models) {
  await testEmbedding(model);
}
