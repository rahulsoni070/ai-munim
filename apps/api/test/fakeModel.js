// A pretend AI server for tests. It speaks the same HTTP language as Gemini or OpenAI,
// so the real client code runs, but it answers with whatever the test tells it to.
import { createServer } from 'node:http';

export async function startFakeModel() {
  const answers = [];
  const requests = [];
  const server = createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw);
    requests.push(body);
    const answer = answers.shift() ?? { status: 500 };
    if (answer.silent) return; // accepts the call and never answers
    res.setHeader('content-type', 'application/json');
    if (answer.status) {
      res.statusCode = answer.status;
      return res.end('{"error":{"message":"the fake model is down"}}');
    }
    res.end(JSON.stringify({
      choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: typeof answer === 'string' ? answer : JSON.stringify(answer) } }],
      usage: { prompt_tokens: 100, completion_tokens: 20 },
    }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}/v1/`,
    requests,
    willAnswer: (...list) => answers.push(...list),
    stop: () => { server.closeAllConnections(); server.close(); },
  };
}
