const { GoogleGenerativeAI } = require("@google/generative-ai");
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
async function run() {
  try {
    const model = genAI.getGenerativeModel({ model: "gemini-3.5-flash" });
    const result = await model.generateContent("hello");
    console.log("Success with 3.5-flash!");
  } catch (e) {
    console.error("error:", e.message);
  }
}
run();
