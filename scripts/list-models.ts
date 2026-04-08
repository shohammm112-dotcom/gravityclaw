import OpenAI from "openai";
import { config } from "../src/config.js";

const openai = new OpenAI({
  apiKey: config.geminiApiKey,
  baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/"
});

async function main() {
  try {
    const list = await openai.models.list();
    console.log(list.data.map(m => m.id).join("\n"));
  } catch (err) {
    console.error(err);
  }
}

main();
