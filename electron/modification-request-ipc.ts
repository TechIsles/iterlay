import { app, BrowserWindow, ipcMain } from "electron";
import { ModificationRequests } from "./application/modification-requests.js";
import { ModificationRequestStore } from "./storage/modification-request-store.js";
import type { BoardStore } from "./storage/board-store.js";
import type { AssetStore } from "./storage/asset-store.js";
import type { HistoryStore } from "./storage/history-store.js";
import type { CreateModificationRequest, FinishModificationRequest } from "../shared/modification-requests.js";

export function registerModificationRequestIpc(boards: BoardStore,assets: AssetStore,history: HistoryStore): ModificationRequests {
  const service = new ModificationRequests(new ModificationRequestStore(app.getPath("userData")),boards,assets,history);
  const changed = async <T extends { boardId: string; id: string }>(action: Promise<T>): Promise<T> => {
    const result = await action;
    for (const window of BrowserWindow.getAllWindows()) if (!window.isDestroyed()) window.webContents.send("workbench:event", { type: "modifications-updated", boardId: result.boardId, requestId: result.id });
    return result;
  };
  ipcMain.handle("modifications:create",(_event,input:CreateModificationRequest)=>changed(service.create(input)));
  ipcMain.handle("modifications:list",(_event,boardId?:string)=>service.list(boardId));
  ipcMain.handle("modifications:get",(_event,id:string)=>service.get(id));
  ipcMain.handle("modifications:clarify",(_event,id:string,instruction:string)=>changed(service.clarify(id,instruction)));
  ipcMain.handle("modifications:prepare",(_event,id:string,claimToken:string)=>changed(service.prepare(id,claimToken)));
  ipcMain.handle("modifications:claim",(_event,id:string,owner:string)=>changed(service.claim(id,owner)));
  ipcMain.handle("modifications:finish",(_event,input:FinishModificationRequest)=>changed(service.finish(input)));
  return service;
}
