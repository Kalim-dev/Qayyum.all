import serverless from 'serverless-http';
import { appPromise } from '../../server';

type LambdaHandler = (event: any, context: any) => Promise<any>;

let lambdaHandler: Promise<LambdaHandler> | null = null;

function getLambdaHandler(): Promise<LambdaHandler> {
  if (!lambdaHandler) {
    lambdaHandler = appPromise.then(
      (app) =>
        serverless(app, {
          request: (req: any) => {
            const url: string = req.url || '/';
            const stripped = url.replace(/^\/\.netlify\/functions\/api/, '');
            req.url = stripped.startsWith('/api') ? stripped : `/api${stripped}`;
          },
        }) as any
    );
  }
  return lambdaHandler;
}

export default async (req: Request): Promise<Response> => {
  const fn = await getLambdaHandler();
  const url = new URL(req.url);
  const headers: Record<string, string> = {};
  req.headers.forEach((value, key) => {
    headers[key] = value;
  });
  const body = req.method !== 'GET' && req.method !== 'HEAD' ? await req.text() : null;

  const result = await fn(
    {
      httpMethod: req.method,
      path: url.pathname,
      headers,
      queryStringParameters: Object.fromEntries(url.searchParams.entries()),
      body: body && body.length ? body : null,
      isBase64Encoded: false,
    },
    {}
  );

  const outHeaders = new Headers();
  for (const [key, value] of Object.entries(result.headers || {})) {
    if (Array.isArray(value)) value.forEach((item) => outHeaders.append(key, String(item)));
    else if (value !== undefined) outHeaders.set(key, String(value));
  }

  let responseBody: BodyInit | null = result.body ?? null;
  if (result.isBase64Encoded && typeof result.body === 'string') {
    responseBody = Buffer.from(result.body, 'base64');
  }

  return new Response(responseBody, {
    status: result.statusCode || 200,
    headers: outHeaders,
  });
};
