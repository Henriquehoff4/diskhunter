import { t } from './i18n';

export interface GuardEnv {
  systemDrive: string;
  windows: string;
  programFiles: string[];
  programData: string;
  users: string;
  otherUsers?: string[];
  userProfile: string;
  appPaths: string[];
}

export type GuardResult = { ok: true } | { ok: false; reason: string };

const DRIVE_ROOT_ITEMS = new Set([
  '$recycle.bin',
  'windows.old',
  'system volume information',
  '$winreagent',
  '$windows.~bt',
  '$windows.~ws',
  'recovery',
  'boot',
  'efi',
  'bootmgr',
  'bootnxt',
  'pagefile.sys',
  'hiberfil.sys',
  'swapfile.sys',
  'dumpstack.log',
  'dumpstack.log.tmp',
  'config.sys',
  'autoexec.bat',
  'msocache',
  'documents and settings',
]);

const WINDOWS_ALLOWED = ['temp', 'softwaredistribution\\download', 'minidump'];
const PROGRAMDATA_ALLOWED = ['microsoft\\windows\\wer\\reportarchive', 'microsoft\\windows\\wer\\reportqueue'];
const PROFILE_KEEP = new Set(['appdata', 'desktop', 'documents', 'downloads', 'pictures', 'videos', 'music', 'onedrive', 'favorites', 'contacts', 'links', 'saved games', 'searches', '3d objects']);
const APPDATA_KEEP = new Set(['local', 'locallow', 'roaming']);
const DEVICE_NAME = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/;
const SHORT_NAME = /~\d/;
const ANY_VOLUME_PROTECTED = new Set(['windows', 'program files', 'program files (x86)', 'program files (arm)', 'programdata']);
const MICROSOFT_SECRETS = /^(local|roaming|locallow)\\microsoft\\(protect|credentials|crypto|systemcertificates|vault)(\\|$)/;
const MICROSOFT_WINDOWS = /^(local|roaming|locallow)\\microsoft\\windows(\\|$)/;
const MICROSOFT_WINDOWS_CACHES = /^local\\microsoft\\windows\\(inetcache|explorer|wer)(\\|$)/;

export function normalizePath(input: string): string | null {
  if (typeof input !== 'string' || input.length === 0 || input.includes('\0')) return null;
  let value = input.replace(/\//g, '\\');
  const lower = value.toLowerCase();
  if (lower.startsWith('\\\\?\\unc\\')) value = '\\\\' + value.slice(8);
  else if (lower.startsWith('\\\\?\\') || lower.startsWith('\\\\.\\')) value = value.slice(4);

  let prefix = '';
  let rest = value;
  const unc = /^\\\\([^\\]+)\\([^\\]+)(.*)$/.exec(value);
  if (unc) {
    const host = unc[1].toLowerCase();
    const admin = /^([a-z])\$$/i.exec(unc[2]);
    if (admin && (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '.')) {
      prefix = `${admin[1].toLowerCase()}:`;
      rest = unc[3];
    } else {
      prefix = `\\\\${host}\\${unc[2].toLowerCase()}`;
      rest = unc[3];
    }
  } else {
    const drive = /^([a-z]):(.*)$/i.exec(value);
    if (!drive) return null;
    if (!drive[2].startsWith('\\') && drive[2].length > 0) return null;
    prefix = `${drive[1].toLowerCase()}:`;
    rest = drive[2];
  }

  const parts: string[] = [];
  for (const raw of rest.split('\\')) {
    if (raw === '' || raw === '.') continue;
    if (raw === '..') {
      parts.pop();
      continue;
    }
    const clean = raw.replace(/[. ]+$/, '').toLowerCase();
    if (clean === '') return null;
    if (clean.includes(':')) return null;
    parts.push(clean);
  }
  return parts.length ? `${prefix}\\${parts.join('\\')}` : `${prefix}\\`;
}

function inside(path: string, parent: string): boolean {
  return path.startsWith(parent.endsWith('\\') ? parent : `${parent}\\`);
}

function relation(path: string, target: string | null): 'same' | 'inside' | 'contains' | 'none' {
  if (!target) return 'none';
  if (path === target) return 'same';
  if (inside(path, target)) return 'inside';
  if (inside(target, path)) return 'contains';
  return 'none';
}

const refuse = (reason: string): GuardResult => ({ ok: false, reason });

export function checkDeletable(input: string, env: GuardEnv): GuardResult {
  const path = normalizePath(input);
  if (!path) return refuse(t('The path could not be understood safely.'));
  const parts = path.split('\\').filter(Boolean);
  if (parts.length <= 1) return refuse(t('The root of a disk can never be deleted.'));

  const isLocalDrive = /^[a-z]:$/.test(parts[0]);
  if (!isLocalDrive && parts.length <= 3) return refuse(t('The root of a network share cannot be deleted.'));
  if (!isLocalDrive && parts[1].endsWith('$')) return refuse(t('Administrative shares are not accepted.'));
  if (parts.some((part) => DEVICE_NAME.test(part))) return refuse(t('The name uses a reserved Windows device.'));
  if (parts.slice(1).some((part) => SHORT_NAME.test(part) && !part.includes('.'))) return refuse(t('Windows short names are not accepted. Use the full path.'));
  if (isLocalDrive && DRIVE_ROOT_ITEMS.has(parts[1])) return refuse(t('Item reserved by Windows.'));
  if (parts.includes('$recycle.bin')) return refuse(t('Items in the Recycle Bin are managed by Windows itself.'));

  const systemDrive = normalizePath(`${env.systemDrive}\\`)?.slice(0, 2);
  if (isLocalDrive && parts[0] !== systemDrive) {
    if (ANY_VOLUME_PROTECTED.has(parts[1])) return refuse(t('System or program folder on another disk. Remove it from that system or with its uninstaller.'));
    if (parts[1] === 'users' && parts.length === 2) return refuse(t('Contains the folders of all users.'));
  }

  const windows = normalizePath(env.windows);
  const windowsRelation = relation(path, windows);
  if (windowsRelation === 'same' || windowsRelation === 'contains') return refuse(t('Contains the Windows folder.'));
  if (windowsRelation === 'inside' && windows) {
    const relative = path.slice(windows.length + 1);
    const allowed = WINDOWS_ALLOWED.some((base) => inside(relative, base));
    if (!allowed) return refuse(t('Protected Windows folder.'));
  }

  for (const entry of env.programFiles) {
    const programFiles = normalizePath(entry);
    const related = relation(path, programFiles);
    if (related === 'same' || related === 'inside') return refuse(t('Installed programs have to be removed with their uninstaller.'));
    if (related === 'contains') return refuse(t('Contains the installed programs folder.'));
  }

  const programData = normalizePath(env.programData);
  const dataRelation = relation(path, programData);
  if (dataRelation === 'same' || dataRelation === 'contains') return refuse(t('Contains system program data.'));
  if (dataRelation === 'inside' && programData) {
    const relative = path.slice(programData.length + 1);
    if (!PROGRAMDATA_ALLOWED.some((base) => inside(relative, base))) return refuse(t('System program data is protected.'));
  }

  const userRoots = new Set([env.users, `${env.systemDrive}\\Users`, ...(env.otherUsers ?? [])].map((entry) => normalizePath(entry)));
  for (const users of userRoots) {
  const usersRelation = relation(path, users);
  if (usersRelation === 'same' || usersRelation === 'contains') return refuse(t('Contains the folders of all users.'));
  if (usersRelation === 'inside' && users) {
    const relative = path.slice(users.length + 1).split('\\');
    if (relative.length === 1) return refuse(t('Folder of a user profile.'));
    if (relative[0] === 'default' || relative[0] === 'default user' || relative[0] === 'all users') return refuse(t('Default Windows profile.'));
    if (relative.length === 2) {
      if (PROFILE_KEEP.has(relative[1])) return refuse(t('Standard profile folder. Its content can be cleaned up, the folder cannot.'));
      if (relative[1].startsWith('ntuser')) return refuse(t('User profile registry.'));
    }
    if (relative[1] === 'appdata') {
      if (relative.length === 3 && APPDATA_KEEP.has(relative[2])) return refuse(t('Essential profile data folder.'));
      const area = relative.slice(2).join('\\');
      if (/^(local|roaming|locallow)\\microsoft(\\windows)?$/.test(area)) return refuse(t('Windows data in the profile.'));
      if (/^local\\packages$/.test(area) || /^local\\microsoft\\windowsapps/.test(area)) return refuse(t('Microsoft Store apps.'));
      if (MICROSOFT_SECRETS.test(area)) return refuse(t('Windows keys and credentials.'));
      if (MICROSOFT_WINDOWS.test(area) && !MICROSOFT_WINDOWS_CACHES.test(area)) return refuse(t('Windows data in the profile.'));
    }
  }
  }

  const profile = normalizePath(env.userProfile);
  const profileRelation = relation(path, profile);
  if (profileRelation === 'same' || profileRelation === 'contains') return refuse(t('Contains your user folder.'));

  for (const entry of env.appPaths) {
    const appPath = normalizePath(entry);
    const related = relation(path, appPath);
    if (related !== 'none') return refuse(t('Files of DiskHunter itself.'));
  }

  return { ok: true };
}

const SAFE_TO_OPEN = new Set(['txt', 'md', 'log', 'csv', 'json', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf', 'epub', 'jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'avif', 'heic', 'heif', 'tif', 'tiff', 'svg', 'mp4', 'mkv', 'webm', 'mov', 'avi', 'wmv', 'm4v', 'mpg', 'mpeg', 'ts', 'm2ts', 'flv', 'mp3', 'wav', 'flac', 'ogg', 'm4a', 'aac', 'wma', 'opus', 'zip', '7z', 'rar', 'tar', 'gz', 'iso']);

export function canOpenDirectly(ext: string): boolean {
  return SAFE_TO_OPEN.has(ext.toLowerCase());
}

export const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'avif', 'ico']);
export const VIDEO_EXTS = new Set(['mp4', 'webm', 'm4v', 'mov', 'ogv']);
export const THUMB_EXTS = new Set(['heic', 'heif', 'tif', 'tiff', 'mkv', 'avi', 'wmv', 'mpg', 'mpeg', 'ts', 'm2ts', 'flv', 'cr2', 'cr3', 'nef', 'arw', 'dng', 'psd', 'pdf']);
