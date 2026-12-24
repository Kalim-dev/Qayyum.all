import serverless from 'serverless-http';
import { appPromise } from '../../server';

let wrapped: ((event: any, context: any) => Promise<any>) | null = null;

async function getHandler(): Promise<(event: any, context: any) => Promise<any>> {
  if (wrapped) return wrapped;
  const app = await appPromise;
  const handler = serverless(app, {
    request: (req: any) => {
      const url: string = req.url || '/';
      const stripped = url.replace(/^\/\.netlify\/functions\/api/, '');
      req.url = stripped.startsWith('/api') ? stripped : `/api${stripped}`;
    },
  }) as any;
  wrapped = handler;
  return handler;
}

export const handler = async (event: any, context: any) => {
  const fn = await getHandler();
  return fn(event, context);
};
