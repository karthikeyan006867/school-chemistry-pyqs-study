import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const DOWNLOADS_DIR = path.resolve(process.cwd(), 'data', 'downloads');
const APK_FILENAME = 'ChemBank12-offline.apk';
const APK_OUTPUT_PATH = path.join(DOWNLOADS_DIR, APK_FILENAME);
const ANDROID_DIR = path.resolve(process.cwd(), 'android');
const GRADLE_APK_PATH = path.join(
  ANDROID_DIR,
  'app',
  'build',
  'outputs',
  'apk',
  'debug',
  'app-debug.apk',
);

export interface ApkBuildStatus {
  ready: boolean;
  building: boolean;
  url: string;
  sizeBytes: number;
  builtAt: string | null;
  error: string | null;
}

let isBuilding = false;
let lastBuildError: string | null = null;

function resolveJavaHome(): string | undefined {
  if (process.env.JAVA_HOME && fs.existsSync(process.env.JAVA_HOME)) {
    return process.env.JAVA_HOME;
  }
  const candidates = [
    '/usr/lib/jvm/java-21-openjdk-amd64',
    '/usr/lib/jvm/java-21-openjdk-arm64',
    '/usr/lib/jvm/java-17-openjdk-amd64',
    '/usr/lib/jvm/java-17-openjdk-arm64',
    '/usr/lib/jvm/default-java',
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return undefined;
}

function runCommandStep(
  cmd: string,
  args: string[],
  cwd: string,
  extraEnv: Record<string, string>,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      env: { ...process.env, ...extraEnv },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderrTail = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      if (text.trim()) {
        console.log(`[APK Build] ${text.trim().slice(-240)}`);
      }
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      stderrTail = (stderrTail + chunk.toString('utf8')).slice(-1500);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${cmd} ${args.join(' ')} failed (${code}): ${stderrTail.trim()}`));
      }
    });
  });
}

export function getApkStatus(): ApkBuildStatus {
  const exists = fs.existsSync(APK_OUTPUT_PATH);
  let sizeBytes = 0;
  let builtAt: string | null = null;
  if (exists) {
    const stat = fs.statSync(APK_OUTPUT_PATH);
    sizeBytes = stat.size;
    builtAt = stat.mtime.toISOString();
  }
  return {
    ready: exists && sizeBytes > 0,
    building: isBuilding,
    url: `/downloads/${APK_FILENAME}`,
    sizeBytes,
    builtAt,
    error: lastBuildError,
  };
}

export function getApkFilePath(): string {
  return APK_OUTPUT_PATH;
}

export async function buildOfflineApk(): Promise<ApkBuildStatus> {
  if (isBuilding) {
    throw new Error('APK build already in progress.');
  }
  if (!fs.existsSync(ANDROID_DIR)) {
    throw new Error('Android project directory has not been initialized yet.');
  }

  isBuilding = true;
  lastBuildError = null;

  try {
    const javaHome = resolveJavaHome();
    const androidHome = fs.existsSync('/opt/android-sdk')
      ? '/opt/android-sdk'
      : process.env.ANDROID_HOME || '/opt/android-sdk';

    const extraEnv: Record<string, string> = {
      ANDROID_HOME: androidHome,
      ANDROID_SDK_ROOT: androidHome,
    };
    if (javaHome) {
      extraEnv.JAVA_HOME = javaHome;
    }

    const rootDir = process.cwd();
    const publicDownloadsDir = path.resolve(rootDir, 'public', 'downloads');
    fs.rmSync(publicDownloadsDir, { recursive: true, force: true });

    const localPropsPath = path.join(ANDROID_DIR, 'local.properties');
    fs.writeFileSync(localPropsPath, `sdk.dir=${androidHome}\n`, 'utf8');

    await runCommandStep('npm', ['run', 'build'], rootDir, extraEnv);
    await runCommandStep('node', ['scripts/build-widget-deck.mjs'], rootDir, extraEnv);
    await runCommandStep('npx', ['cap', 'sync', 'android'], rootDir, extraEnv);
    await runCommandStep(
      './gradlew',
      ['assembleDebug', '--no-daemon', '--max-workers=1'],
      ANDROID_DIR,
      extraEnv,
    );

    if (!fs.existsSync(GRADLE_APK_PATH)) {
      throw new Error('Gradle finished without producing app-debug.apk');
    }

    if (!fs.existsSync(DOWNLOADS_DIR)) {
      fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
    }
    if (!fs.existsSync(publicDownloadsDir)) {
      fs.mkdirSync(publicDownloadsDir, { recursive: true });
    }
    fs.copyFileSync(GRADLE_APK_PATH, APK_OUTPUT_PATH);
    fs.copyFileSync(GRADLE_APK_PATH, path.join(publicDownloadsDir, APK_FILENAME));
    return getApkStatus();
  } catch (err) {
    lastBuildError = err instanceof Error ? err.message : String(err);
    throw err;
  } finally {
    isBuilding = false;
  }
}
