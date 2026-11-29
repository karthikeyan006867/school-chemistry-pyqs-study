import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { chemistryStore } from './server/store.ts';
import { NEXTCLOUD_SOURCE_INFO } from './server/nextcloud.ts';
import { generateQuestionAnswer } from './server/extractor.ts';
import { buildOfflineApk, getApkFilePath, getApkStatus } from './server/apkBuilder.ts';

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/papers', async (req, res) => {
    try {
      const refresh = req.query.refresh === 'true';
      const papers = await chemistryStore.getCatalog(refresh);
      res.json({
        sourceUrl: NEXTCLOUD_SOURCE_INFO.shareUrl,
        papers,
        batch: chemistryStore.getBatchState(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch Nextcloud catalog';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/questions', (_req, res) => {
    const questions = chemistryStore.getAllQuestions();
    res.json({
      questions,
      total: questions.length,
      batch: chemistryStore.getBatchState(),
    });
  });

  app.get('/api/answers', (_req, res) => {
    res.json({
      answers: chemistryStore.getAllAnswers(),
    });
  });

  app.get('/api/answers/prebake/status', (_req, res) => {
    res.json(chemistryStore.getPrebakeStatus());
  });

  app.post('/api/answers/prebake', async (_req, res) => {
    try {
      const result = await chemistryStore.startAnswerPrebake();
      res.status(202).json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to start answer prebake';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/questions/:questionId/answer', async (req, res) => {
    const { questionId } = req.params;
    if (!questionId || typeof questionId !== 'string') {
      res.status(400).json({ error: 'Invalid questionId' });
      return;
    }

    const cached = chemistryStore.getCachedAnswer(questionId);
    if (cached && req.query.force !== 'true') {
      res.json({ answer: cached });
      return;
    }

    const question = chemistryStore.getQuestionById(questionId);
    if (!question) {
      res.status(404).json({ error: 'Question not found in extracted cache' });
      return;
    }

    try {
      const answer = await generateQuestionAnswer(question);
      chemistryStore.saveAnswer(answer);
      res.json({ answer });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate answer';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/extract', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        paperIds?: unknown;
        year?: unknown;
        includeVI?: unknown;
        force?: unknown;
      };

      const paperIds = Array.isArray(body.paperIds)
        ? body.paperIds.filter((id): id is string => typeof id === 'string')
        : undefined;
      const year = typeof body.year === 'number' && Number.isInteger(body.year) ? body.year : undefined;
      const includeVI = body.includeVI === true;
      const force = body.force === true;

      const result = await chemistryStore.startExtraction({
        paperIds,
        year,
        includeVI,
        force,
      });

      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to start extraction';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/extract/cancel', (_req, res) => {
    chemistryStore.cancelExtraction();
    res.json({ ok: true, batch: chemistryStore.getBatchState() });
  });

  app.get('/api/extract/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    chemistryStore.addSseClient(res);

    const keepAlive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      chemistryStore.removeSseClient(res);
    });
  });

  app.delete('/api/cache/:paperId', (req, res) => {
    const { paperId } = req.params;
    if (!paperId || typeof paperId !== 'string') {
      res.status(400).json({ error: 'Invalid paperId' });
      return;
    }
    chemistryStore.clearPaperCache(paperId);
    res.json({ ok: true });
  });

  app.get('/api/apk/status', (_req, res) => {
    res.json(getApkStatus());
  });

  app.post('/api/apk/build', (_req, res) => {
    const status = getApkStatus();
    if (!status.building) {
      void buildOfflineApk().catch((err) => {
        console.error('APK build failed:', err);
      });
    }
    res.status(202).json(getApkStatus());
  });

  app.get('/downloads/ChemBank12-offline.apk', (_req, res) => {
    let filePath = getApkFilePath();
    if (!fs.existsSync(filePath)) {
      filePath = path.resolve(process.cwd(), 'public', 'downloads', 'ChemBank12-offline.apk');
    }
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'APK has not been built yet.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="ChemBank12-offline.apk"');
    res.sendFile(filePath);
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`ChemBank 12 server listening on http://0.0.0.0:${port}`);
    setTimeout(() => {
      void chemistryStore.autoStartAllStandard();
    }, 1500);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
