import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import mdx from '@mdx-js/rollup'
import type { ApiRequest, ApiResponse } from './api/_utils'
import githubHandler from './api/github'
import likesHandler from './api/likes'
import subscribeHandler from './api/subscribe'
import contactHandler from './api/contact'
import clapsHandler from './api/claps'
import photoLikesHandler from './api/photo-likes'
import visitHandler from './api/visit'
import viewsHandler from './api/views'
import chatHandler from './api/chat'

type ApiHandler = (req: ApiRequest, res: ApiResponse) => Promise<unknown>;

const createApiPlugin = (name: string, route: string, handler: ApiHandler): Plugin => ({
  name,
  configureServer(server) {
    server.middlewares.use(route, async (req, res) => {
      res.setHeader('Content-Type', 'application/json');
      try {
        await handler(req as ApiRequest, {
          status(code: number) {
            res.statusCode = code;
            return this;
          },
          setHeader(headerName: string, value: string) {
            res.setHeader(headerName, value);
          },
          json(body: unknown) {
            res.end(JSON.stringify(body));
          },
        });
      } catch (error) {
        console.error(`Unhandled error in ${route}:`, error);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader('Cache-Control', 'no-store');
        }
        if (!res.writableEnded) {
          res.end(JSON.stringify({ error: 'Internal server error.' }));
        }
      }
    });
  },
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Populate process.env for local serverless handlers
  Object.assign(process.env, env);

  return {
    plugins: [
      { enforce: 'pre', ...mdx() },
      react(),
      createApiPlugin('github-api', '/api/github', githubHandler),
      createApiPlugin('likes-api', '/api/likes', likesHandler),
      createApiPlugin('subscribe-api', '/api/subscribe', subscribeHandler),
      createApiPlugin('contact-api', '/api/contact', contactHandler),
      createApiPlugin('claps-api', '/api/claps', clapsHandler),
      createApiPlugin('photo-likes-api', '/api/photo-likes', photoLikesHandler),
      createApiPlugin('visit-api', '/api/visit', visitHandler),
      createApiPlugin('views-api', '/api/views', viewsHandler),
      createApiPlugin('chat-api', '/api/chat', chatHandler),
    ],
  };
})

