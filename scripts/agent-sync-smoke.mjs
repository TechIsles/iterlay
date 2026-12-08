import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

// 仅连接已启动的隔离开发服务；模型由本地固定图片服务替代。
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const userData = process.env.ITERLAY_AGENT_SYNC_USER_DATA;
const url = process.env.ITERLAY_AGENT_SYNC_URL;
assert(userData && url && ["127.0.0.1", "localhost"].includes(new URL(url).hostname), "必须指定隔离数据目录与本地开发页");
assert(path.resolve(userData).startsWith(path.join(root, "tmp") + path.sep), "回归只允许使用项目tmp中的隔离数据");
const session = process.env.ITERLAY_AGENT_SYNC_SESSION || "iterlay-agent-sync-smoke";
const run = promisify(execFile);
const output = path.join(root, "output", "agent-sync-20261205");
await mkdir(output, { recursive: true });
const browser = async (...args) => {
  const { stdout } = await run("agent-browser", ["--session", session, "--json", ...args], { maxBuffer: 8 * 1024 * 1024 });
  const body = JSON.parse(stdout);
  assert(body.success, body.error);
  return body.data;
};
const evaluate = async (source) => (await browser("eval", "-b", Buffer.from(source).toString("base64"))).result;
const cli = async (...args) => {
  const { stdout } = await run(process.env.ITERLAY_AGENT_SYNC_CLI || "iterlay", [
    ...args, "--app-path", "/Applications/Iterlay.app", "--user-data-path", userData, "--no-launch", "--json"
  ], { maxBuffer: 8 * 1024 * 1024 });
  const body = JSON.parse(stdout);
  assert(body.ok, JSON.stringify(body.error));
  return body.data;
};
const wait = async (check, description) => {
  const until = Date.now() + 30_000;
  while (Date.now() < until) {
    try { if (await check()) return; } catch { /* 开发服务重连后再次核验条件，不把重连中间态当成通过。 */ }
    await new Promise(resolve => setTimeout(resolve, 70));
  }
  throw new Error(`等待超时：${description}`);
};
const fixture = await readFile(path.join(root, "demo-assets/lamp-sage.jpg"));
const pending = [];
let calls = 0;
const server = createServer((request, response) => {
  const chunks = [];
  request.on("data", (chunk) => chunks.push(chunk));
  request.on("end", () => {
    const raw = Buffer.concat(chunks).toString();
    let count = 1;
    try { count = JSON.parse(raw).n || 1; } catch { count = Number(/name="n"\r\n\r\n(\d+)/u.exec(raw)?.[1] || 1); }
    calls++;
    pending.push(() => response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({
      data: Array.from({ length: count }, () => ({ b64_json: fixture.toString("base64") }))
    })));
  });
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const providerUrl = `http://127.0.0.1:${server.address().port}`;
const results = [];
const record = (name, detail) => { results.push({ name, passed: true, detail }); console.log(`通过：${name}`); };
let oldSettings;
try {
  await browser("open", url);
  await wait(() => evaluate("Boolean(window.imageWorkbench && document.documentElement.dataset.workbenchConnection==='connected')"), "开发页连接");
  oldSettings = await evaluate("window.imageWorkbench.getSettings()");
  await evaluate(`(async()=>{
    const api=window.imageWorkbench, settings=await api.getSettings();
    await api.saveSettings({...settings, providers:[{id:'agent-sync-fixture',name:'并发离线验证',type:'openai-compatible',apiMode:'images',baseUrl:${JSON.stringify(providerUrl)},generationEndpoint:'/v1/images/generations',referenceEndpoint:'/v1/images/edits',model:'fixture',supportsReferenceImages:true}],
      activeProviderId:'agent-sync-fixture',memoryEnabled:false,boardAssistantEnabled:false,editSmartSuggestionsEnabled:false,boardAssistantAwarenessEnabled:false,boardAssistantIntentSuggestionsEnabled:false,
      theme:'light',language:'zh-CN',apiKeyByProviderId:{'agent-sync-fixture':'offline-test-only'}});
    for(const name of ['board','library','gallery','edit','demo-start']) await api.markOnboardingSeen('iterlay.onboarding.'+name+'.v1','completed');
    return true;
  })()`);
  await browser("open", url);
  await wait(() => evaluate("Boolean(window.imageWorkbench && document.documentElement.dataset.workbenchConnection==='connected')"), "设置加载");
  const board = await cli("boards", "create", "--name", "双端协同自动回归");
  const imported = await cli("assets", "import", "--input", path.join(root, "demo-assets/lamp-sage.jpg"), "--board", board.id);
  await evaluate(`window.imageWorkbench.appendBoardNodes(${JSON.stringify(board.id)},[{id:'sync-text',type:'text',text:'原始文本',x:430,y:420,displayWidth:280,displayHeight:100}])`);
  await cli("boards", "open", board.id);
  await wait(() => evaluate(`(async()=> (await window.imageWorkbench.getBoardsState()).lastOpenedBoardId===${JSON.stringify(board.id)} && Boolean(document.querySelector('textarea[placeholder^="描述"]')) && Boolean(document.querySelector('[data-id="sync-text"]')))()`), "测试画板打开");
  await browser("find", "role", "textbox", "fill", "保留这份本地创作草稿", "--name", "描述你想要的画面…（Enter 生成）");
  const original = await evaluate(`(()=>{
    window.__syncCanvas=document.querySelector('.react-flow');
    window.__syncViewport=document.querySelector('.react-flow__viewport').style.transform;
    window.__syncPageToken=crypto.randomUUID();
    window.__syncEvents=[];
    window.imageWorkbench.onWorkbenchEvent(event=>window.__syncEvents.push(event));
    return {token:window.__syncPageToken,viewport:window.__syncViewport};
  })()`);
  const other = await cli("boards", "create", "--name", "Agent后台新画板");
  await wait(() => evaluate(`document.querySelector('button[aria-label^="切换画板"]')?.getAttribute('aria-label')?.includes('双端协同自动回归')`), "后台建板不抢画板");
  record("后台新建画板保持当前画板", { otherBoard: other.id });

  const submit = async (requestId, extra = []) => cli("image", "generate", "--board", board.id, "--prompt", "仅使用离线固定图片", "--provider", "agent-sync-fixture", "--model", "fixture",
    "--request-id", requestId, "--delivery-format", "png", "--delivery-size", "600x600", "--fit", "contain", "--async", ...extra);
  const task = await submit("sync-first-" + Date.now());
  await wait(() => pending.length === 1, "CLI模拟请求进入本地Provider");
  await browser("find", "role", "textbox", "fill", "CLI生成时继续编辑的文本", "--name", "文本内容");
  const active = await cli("boards", "show", board.id);
  const image = active.nodes.find(node => node.imagePath === imported.path);
  assert(image);
  await cli("call", "move_image", "--input", JSON.stringify({ boardId: board.id, nodeId: image.id, x: 110, y: 150 }));
  pending.shift()();
  await cli("tasks", "wait", task.generationId);
  await wait(() => evaluate("document.querySelectorAll('[data-generation-status]').length===0"), "占位结束");
  const state = await evaluate(`(()=>({
    sameCanvas:window.__syncCanvas===document.querySelector('.react-flow'),
    viewport:document.querySelector('.react-flow__viewport').style.transform,
    token:window.__syncPageToken,
    text:document.querySelector('[aria-label="文本内容"]')?.value,
    drafts:[...document.querySelectorAll('textarea,input')].map(e=>e.value),
    nodeCount:document.querySelectorAll('.react-flow__node').length
  }))()`);
  assert(state.sameCanvas, "外部生成不能卸载画布");
  assert.equal(state.token, original.token, "不能重载页面");
  assert.equal(state.viewport, original.viewport, "不能跳动画布视口");
  assert.equal(state.text, "CLI生成时继续编辑的文本");
  assert(state.drafts.includes("保留这份本地创作草稿"), "不能丢失输入草稿");
  const persisted = await cli("boards", "show", board.id);
  assert.equal(persisted.nodes.find(node => node.id === "sync-text").text, state.text);
  assert.equal(persisted.nodes.find(node => node.id === image.id).x, 110);
  const completedTask = await cli("tasks", "get", task.generationId);
  const generated = persisted.nodes.find(node => node.source === "generated" && node.jobId === completedTask.job.id);
  assert(generated && !generated.versions?.length, "一次生成不应出现双版本");
  assert(generated.original?.imagePath, "模型原图引用必须保留");
  record("生成过程中两端修改、草稿和视口均保留", state);

  const a = await submit("sync-parallel-a-" + Date.now());
  const b = await submit("sync-parallel-b-" + Date.now());
  await wait(() => pending.length === 2, "两个并发请求");
  pending.shift()();
  await cli("tasks", "wait", a.generationId);
  assert.equal((await cli("tasks", "get", b.generationId)).status, "running", "另一并发任务必须仍在运行");
  pending.shift()();
  await cli("tasks", "wait", b.generationId);
  await wait(() => evaluate("document.querySelectorAll('[data-generation-status]').length===0"), "并发任务完成");
  record("并发任务完成互不干扰", { calls });
  // 桌面端发起生成的同时，Codex端也发起生成；两边使用同一个真实后台。
  await evaluate(`(()=>{const b=document.querySelector('[aria-label="展开创作输入区"]');if(b&&!b.closest('[inert]'))b.click();})()`);
  await browser("find", "role", "textbox", "fill", "桌面端同时创作", "--name", "描述你想要的画面…（Enter 生成）");
  await browser("find", "role", "button", "click", "--name", "生成 1 张", "--exact");
  await wait(() => pending.length === 1, "桌面端请求进入离线Provider");
  const mixed = await submit("sync-mixed-" + Date.now());
  await wait(() => pending.length === 2, "桌面与Codex两端同时生成");
  pending.shift()();
  await wait(async () => {
    const current=await cli("boards","show",board.id);
    return current.nodes.filter(node=>node.source==='generated').length>=4;
  }, "桌面生成结果落盘");
  // 在用户持续拖动时接收Agent结果，不能把位置恢复到拖动前。
  await cli("call","focus_nodes","--input",JSON.stringify({boardId:board.id,nodeIds:[image.id]}));
  await wait(()=>evaluate(`Boolean(document.querySelector('[data-id="${image.id}"]'))`),"定位拖动目标");
  await evaluate(`new Promise(resolve=>{let before='',stable=0;const check=()=>{const value=document.querySelector('.react-flow__viewport').style.transform;stable=value===before?stable+1:0;before=value;if(stable>=3)resolve(true);else requestAnimationFrame(check);};requestAnimationFrame(check);})`);
  const box=await evaluate(`(()=>{const r=document.querySelector('[data-id="${image.id}"]').getBoundingClientRect();return {x:r.x+30,y:r.y+30,nodeX:r.x,nodeY:r.y};})()`);
  await browser("mouse","move",String(Math.round(box.x)),String(Math.round(box.y)));
  await browser("mouse","down","left");
  await browser("mouse","move",String(Math.round(box.x+65)),String(Math.round(box.y+35)),"--duration","200","--steps","10");
  const dragged=await evaluate(`(()=>{const r=document.querySelector('[data-id="${image.id}"]').getBoundingClientRect();return {x:r.x,y:r.y};})()`);
  assert(Math.hypot(dragged.x-box.nodeX,dragged.y-box.nodeY)>20,"验证必须实际移动节点");
  pending.shift()();
  await cli("tasks","wait",mixed.generationId);
  await wait(async()=> (await cli("boards","show",board.id)).nodes.filter(node=>node.source==='generated').length===5,"两端结果均落盘且不重复");
  await evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
  const afterDrag=await evaluate(`(()=>{const r=document.querySelector('[data-id="${image.id}"]').getBoundingClientRect();return {x:r.x,y:r.y};})()`);
  await browser("mouse","up","left");
  assert(Math.abs(afterDrag.x-dragged.x)<2&&Math.abs(afterDrag.y-dragged.y)<2,"Agent结果不能打断正在进行的拖动");
  record("桌面与Codex同时生成，拖动不中断且结果不重复", {calls,dragged,afterDrag});

  const beforeUndo = await cli("boards", "show", board.id);
  await browser("find", "role", "button", "click", "--name", "撤销", "--exact");
  await wait(() => evaluate("document.documentElement.dataset.boardSaveState==='saved'"), "撤销后保存");
  const afterUndo = await cli("boards", "show", board.id);
  const agentJobs=await Promise.all([task,a,b,mixed].map(async operation=>(await cli("tasks","get",operation.generationId)).job.id));
  const generatedIds = beforeUndo.nodes.filter(node => agentJobs.includes(node.jobId)).map(node=>node.id);
  assert(generatedIds.every(id=>afterUndo.nodes.some(node=>node.id===id)), "本地撤销不能删除外部新增作品");
  record("本地撤销保留Agent新增作品", {generatedCount:generatedIds.length});
  await cli("call", "fit_board_view", "--input", JSON.stringify({boardId:board.id}));
  await browser("screenshot", path.join(output, "concurrent-generation.png"));
  await writeFile(path.join(output, "result.json"), JSON.stringify({ passed: true, modelCalls: calls, realModelCalls: 0, boardId: board.id, checks: results }, null, 2));
} catch (error) {
  await writeFile(path.join(output, "result.json"), JSON.stringify({ passed: false, checks: results, error: String(error) }, null, 2));
  throw error;
} finally {
  while (pending.length) pending.shift()();
  server.closeAllConnections();
  server.close();
  // 保留隔离画板作为证据；清除指向已关闭Provider的测试设置。
  if (oldSettings) await evaluate(`window.imageWorkbench.saveSettings(${JSON.stringify(oldSettings)})`).catch(() => undefined);
}
