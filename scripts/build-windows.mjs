// 把 dist/ 装进 Windows 外壳（windows/Shell.cs，用系统自带的 WebView2 显示页面），输出到 out/windows。
//   node scripts/build-windows.mjs         文件夹与便携版 ZIP
//   node scripts/build-windows.mjs --dir   只要文件夹
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import JSZip from 'jszip';

const root = resolve(import.meta.dirname, '..');
const source = join(root, 'windows');
const dist = join(root, 'dist');
const out = join(root, 'out', 'windows');
// 文件名一律用英文；窗口标题与程序信息仍是中文。
const app = join(out, 'StormArchive');
const { version, buildNumber, build } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
// 编译器随 Windows 10 / 11 自带的 .NET Framework 4 提供，不需要另装。
const compiler = join(process.env.WINDIR ?? 'C:/Windows', 'Microsoft.NET/Framework64/v4.0.30319/csc.exe');

if (!existsSync(join(dist, 'index.html'))) throw new Error('缺少 dist/，请先执行 npm run build');
if (!existsSync(compiler)) throw new Error('没有找到 Windows 自带的 C# 编译器，Windows 版只能在 Windows 上打包');

rmSync(app, { recursive: true, force: true });
mkdirSync(app, { recursive: true });

const about = join(out, 'About.cs');
writeFileSync(about, `\ufeffusing System.Reflection;
[assembly: AssemblyTitle("暴雨档案")]
[assembly: AssemblyProduct("暴雨档案")]
[assembly: AssemblyCopyright("${build.copyright}")]
[assembly: AssemblyVersion("${version}.${buildNumber}")]
[assembly: AssemblyInformationalVersion("${version}")]
[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.6.2")]
`);
execFileSync(compiler, [
  '/nologo', '/target:winexe', '/platform:x64', '/optimize+',
  `/win32manifest:${join(source, 'app.manifest')}`,
  `/win32icon:${join(root, 'build', 'icon.ico')}`,
  `/r:${join(source, 'lib', 'Microsoft.Web.WebView2.Core.dll')}`,
  `/out:${join(app, 'StormArchive.exe')}`,
  join(source, 'Shell.cs'), about,
], { stdio: 'inherit' });

cpSync(join(source, 'lib'), app, { recursive: true });
cpSync(dist, join(app, 'app'), { recursive: true });
copyFileSync(join(root, 'docs', 'PORTABLE-README.txt'), join(app, 'README.txt'));

if (!process.argv.includes('--dir')) {
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
  );
  const zip = new JSZip();
  for (const file of walk(app)) zip.file(relative(app, file).split(sep).join('/'), readFileSync(file));
  const target = join(out, `StormArchive-${version}-Windows-x64-portable.zip`);
  writeFileSync(target, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
  console.log(`已生成 ${relative(root, target)}`);
} else console.log(`已生成 ${relative(root, app)}`);
