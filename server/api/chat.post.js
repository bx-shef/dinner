import { shopping, products, needs } from "../../shared/menu";
export default defineEventHandler(async (e) => {
  const { messages } = await readBody(e);
  if (
    !Array.isArray(messages) ||
    messages.length < 1 ||
    messages.length > 20 ||
    messages.some(
      (m) =>
        !["user", "assistant"].includes(m.role) ||
        typeof m.content !== "string" ||
        m.content.length > 4000,
    )
  )
    throw createError({ statusCode: 400 });
  const { data: s } = await household();
  if (process.env.DEEPSEEK_API_KEY) {
    const result = await $fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      timeout: 45000,
      headers: { Authorization: "Bearer " + process.env.DEEPSEEK_API_KEY },
      body: {
        model: process.env.DEEPSEEK_MODEL || "deepseek-chat",
        messages: [
          {
            role: "system",
            content:
              "Ты помогаешь семье с меню. Отвечай кратко по-русски. Учитывай ограничения каждого и исключай суп для ссобойки. Ты можешь давать советы. Все изменения подтверждаются в интерфейсе. Данные приложения: " +
              JSON.stringify({ state: s, products, shopping: shopping(s) }),
          },
          ...messages,
        ],
      },
    });
    return { text: result.choices[0].message.content, source: "DeepSeek" };
  }
  const question = messages.at(-1).content.toLowerCase();
  let text;
  if (/куп|магазин/.test(question))
    text =
      Object.entries(shopping(s))
        .map(([k, v]) => s.products[k] + " — " + v + " г")
        .join("\n") || "Все продукты уже есть.";
  else if (/меню|готовить|ужин/.test(question))
    text = Object.entries(needs(s))
      .map(([id, n]) => s.recipes[id][0] + " — " + n + " порц.")
      .join("\n");
  else if (/остат|готово/.test(question))
    text =
      Object.entries(s.cooked)
        .map(
          ([id, n]) =>
            s.recipes[id][0] + " — " + (n - (s.eaten[id] || 0)) + " порц.",
        )
        .join("\n") || "Готовые порции пока не внесены.";
  else
    text =
      "Могу показать меню, готовые остатки и список покупок. Для свободного диалога подключите DeepSeek в настройках сервера.";
  return { text, source: "Локальная справка" };
});
