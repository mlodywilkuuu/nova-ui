const { app, BrowserWindow, ipcMain, screen, shell, dialog, Tray, Menu, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const { exec, spawn } = require('child_process');
const https = require('https');
const UPDATE_URL = 'https://raw.githubusercontent.com/mlodywilkuuu/nova-ui/main/version.json';
function cmpVer(a,b){const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++){if((x[i]||0)!==(y[i]||0))return (x[i]||0)-(y[i]||0)}return 0}
function getJson(url){return new Promise((res,rej)=>{https.get(url,{headers:{'User-Agent':'NovaUI'}},r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}})}).on('error',rej)})}
function download(url,file){return new Promise((res,rej)=>{const go=u=>https.get(u,{headers:{'User-Agent':'NovaUI'}},r=>{if([301,302,307,308].includes(r.statusCode))return go(r.headers.location);const out=fs.createWriteStream(file);r.pipe(out);out.on('finish',()=>out.close(res))}).on('error',rej);go(url)})}
async function checkUpdate(manual=false){
  try{
    const info=await getJson(UPDATE_URL);
    const current=require('../package.json').version;
    if(cmpVer(info.version,current)<=0){ if(manual) dialog.showMessageBox({message:'Masz najnowszą wersję Nova UI '+current}); return false; }
    const zip=path.join(app.getPath('temp'),'Nova-UI-update.zip');
    await download(info.download,zip);
    const appDir=path.dirname(process.execPath);
    const script=path.join(app.getPath('temp'),'nova-update.ps1');
    fs.writeFileSync(script,`
Start-Sleep -Seconds 2
$zip='${zip.replace(/'/g,"''")}'
$dest='${appDir.replace(/'/g,"''")}'
$tmp=Join-Path $env:TEMP 'nova-ui-new'
Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
Expand-Archive -Path $zip -DestinationPath $tmp -Force
$src=Get-ChildItem $tmp -Directory | Select-Object -First 1
Copy-Item (Join-Path $src.FullName '*') $dest -Recurse -Force
Start-Process (Join-Path $dest 'Nova UI.exe')
`);
    spawn('powershell.exe',['-ExecutionPolicy','Bypass','-File',script],{detached:true,stdio:'ignore'}).unref();
    app.quit(); return true;
  }catch(e){ if(manual) dialog.showErrorBox('Aktualizacja','Nie udało się sprawdzić aktualizacji z GitHub.'); return false; }
}

let dock, settings, tray, island, menuWin;
const configPath = () => path.join(app.getPath('userData'), 'config.json');
const defaults = {
  theme: 'glass-dark', accent: '#8b5cf6', blur: 24, opacity: 72, radius: 24,
  iconSize: 48, spacing: 10, animation: 'bounce', speed: 220, position: 'bottom',
  showClock: true, showLabels: false, autoHide: false, island: true, customCss: '', modules:{dock:true,island:true,menu:true,clock:true}, animations:true,
  items: [
    { type:'app', name:'Eksplorator', icon:'📁', path:'explorer.exe' },
    { type:'app', name:'Przeglądarka', icon:'🌐', path:'https://www.google.com' },
    { type:'app', name:'Notatnik', icon:'📝', path:'notepad.exe' },
    { type:'app', name:'Kalkulator', icon:'🧮', path:'calc.exe' },
    { type:'folder', name:'Narzędzia', icon:'🗂️', children:[
      { name:'Panel sterowania', icon:'⚙️', path:'control.exe' },
      { name:'Menedżer zadań', icon:'📊', path:'taskmgr.exe' },
      { name:'Wiersz polecenia', icon:'⌨️', path:'cmd.exe' }
    ]}
  ]
};
function loadConfig(){
  try { return { ...defaults, ...JSON.parse(fs.readFileSync(configPath(),'utf8')) }; }
  catch { return structuredClone(defaults); }
}
function saveConfig(c){ fs.mkdirSync(path.dirname(configPath()),{recursive:true}); fs.writeFileSync(configPath(), JSON.stringify(c,null,2)); }
let config = null;

function dockBounds(){
  const { workArea } = screen.getPrimaryDisplay();
  const horizontal = ['bottom','top'].includes(config.position);
  const w = horizontal ? Math.min(980, workArea.width-40) : 92;
  const h = horizontal ? 92 : Math.min(760, workArea.height-40);
  let x = workArea.x + Math.round((workArea.width-w)/2);
  let y = workArea.y + workArea.height - h - 12;
  if(config.position==='top') y = workArea.y + 12;
  if(config.position==='left'){ x = workArea.x + 12; y = workArea.y + Math.round((workArea.height-h)/2); }
  if(config.position==='right'){ x = workArea.x + workArea.width - w - 12; y = workArea.y + Math.round((workArea.height-h)/2); }
  return { x,y,width:w,height:h };
}
function createDock(){
  dock = new BrowserWindow({
    ...dockBounds(), frame:false, transparent:true, resizable:false, movable:false,
    alwaysOnTop:true, skipTaskbar:true, hasShadow:false,
    webPreferences:{ preload:path.join(__dirname,'preload.js'), contextIsolation:true }
  });
  dock.setAlwaysOnTop(true,'screen-saver');
  dock.loadFile(path.join(__dirname,'dock.html'));
}
function createIsland(){
  const { workArea } = screen.getPrimaryDisplay();
  island = new BrowserWindow({x:workArea.x+Math.round(workArea.width/2)-170,y:workArea.y+10,width:340,height:64,frame:false,transparent:true,resizable:false,movable:false,alwaysOnTop:true,skipTaskbar:true,hasShadow:false,webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true}});
  island.setAlwaysOnTop(true,'screen-saver');
  island.loadFile(path.join(__dirname,'island.html'));
  if(!config.island) island.hide();
}
function createMenu(){
  const { workArea } = screen.getPrimaryDisplay();
  menuWin = new BrowserWindow({x:workArea.x+Math.round(workArea.width/2)-330,y:workArea.y+workArea.height-650,width:660,height:540,frame:false,transparent:true,resizable:false,movable:false,alwaysOnTop:true,skipTaskbar:true,show:false,hasShadow:false,webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true}});
  menuWin.loadFile(path.join(__dirname,'menu.html'));
  menuWin.on('blur',()=>menuWin.hide());
}
function createSettings(){
  if(settings){ settings.focus(); return; }
  settings = new BrowserWindow({
    width:980, height:720, minWidth:760, minHeight:560, backgroundColor:'#0b0b12',
    title:'Nova UI — Ustawienia', autoHideMenuBar:true,
    webPreferences:{ preload:path.join(__dirname,'preload.js'), contextIsolation:true }
  });
  settings.loadFile(path.join(__dirname,'settings.html'));
  settings.on('closed',()=>settings=null);
}
function broadcast(){
  dock?.setBounds(dockBounds());
  dock?.webContents.send('config', config);
  island?.webContents.send('config', config);
  menuWin?.webContents.send('config', config);
  if(island) (config.island && config.modules?.island!==false) ? island.show() : island.hide();
  if(dock) config.modules?.dock===false ? dock.hide() : dock.show();
  settings?.webContents.send('config', config);
}
app.whenReady().then(()=>{
  config = loadConfig();
  createDock(); createIsland(); createMenu(); createSettings(); setTimeout(()=>checkUpdate(false),3000);
  const icon = nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=');
  try{ tray = new Tray(icon); }catch(e){ tray=null; }
  tray?.setToolTip('Nova UI');
  tray?.setContextMenu(Menu.buildFromTemplate([
    { label:'Ustawienia', click:createSettings },
    { label:'Pokaż/ukryj pasek', click:()=> dock.isVisible()?dock.hide():dock.show() },
    { type:'separator' }, { label:'Zamknij', click:()=>app.quit() }
  ]));
});
app.on('window-all-closed', e=>e.preventDefault());

ipcMain.handle('get-config', ()=>config);
ipcMain.handle('set-config', (_e,c)=>{ config={...config,...c}; saveConfig(config); broadcast(); return config; });
ipcMain.handle('open-settings', ()=>createSettings());
ipcMain.handle('launch', async (_e,p)=>{
  if(!p) return;
  if(/^https?:\/\//i.test(p)) return shell.openExternal(p);
  if(/^[a-z0-9_.-]+\.exe$/i.test(p)) { exec(`start "" "${p}"`); return; }
  const err = await shell.openPath(p);
  if(err) exec(`start "" "${p.replace(/"/g,'')}"`);
});
ipcMain.handle('pick-app', async ()=>{
  const r = await dialog.showOpenDialog(settings||dock,{
    title:'Wybierz aplikację lub plik', properties:['openFile'],
    filters:[{name:'Aplikacje i skróty',extensions:['exe','lnk','bat','cmd']},{name:'Wszystkie pliki',extensions:['*']}]
  });
  if(r.canceled || !r.filePaths[0]) return null;
  const p=r.filePaths[0];
  return { type:'app', name:path.basename(p).replace(/\.(exe|lnk|bat|cmd)$/i,''), icon:'✨', path:p };
});
ipcMain.handle('check-update', ()=>checkUpdate(true));
ipcMain.handle('toggle-menu', ()=>{ if(config.modules?.menu===false) return; if(menuWin.isVisible()) menuWin.hide(); else { menuWin.show(); menuWin.focus(); } });
ipcMain.handle('hide-menu', ()=>menuWin?.hide());
ipcMain.handle('pick-css', async ()=>{
  const r=await dialog.showOpenDialog(settings||dock,{title:'Wybierz plik CSS',properties:['openFile'],filters:[{name:'CSS',extensions:['css']}]});
  if(r.canceled||!r.filePaths[0]) return null;
  return fs.readFileSync(r.filePaths[0],'utf8');
});
ipcMain.handle('export-theme', async ()=>{
  const r=await dialog.showSaveDialog(settings||dock,{title:'Eksportuj motyw',defaultPath:'nova-motyw.json',filters:[{name:'JSON',extensions:['json']}]});
  if(r.canceled||!r.filePath) return false;
  fs.writeFileSync(r.filePath,JSON.stringify(config,null,2)); return true;
});
ipcMain.handle('import-theme', async ()=>{
  const r=await dialog.showOpenDialog(settings||dock,{title:'Importuj motyw',properties:['openFile'],filters:[{name:'JSON',extensions:['json']}]});
  if(r.canceled||!r.filePaths[0]) return null;
  config={...defaults,...JSON.parse(fs.readFileSync(r.filePaths[0],'utf8'))};
  saveConfig(config); broadcast(); return config;
});
ipcMain.handle('reset-config', ()=>{ config=structuredClone(defaults); saveConfig(config); broadcast(); return config; });
