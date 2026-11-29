import { buildStoreZip, ZipEntryInput } from './godotExporter';
import {
  GLB_EXTRAS_READER_GD,
  GRIP_MODIFIER_GD,
  PLUGIN_CFG,
  PLUGIN_GD,
  PLUGIN_README,
  RIG_MATH_SOLVER_GD,
} from './godotPlugin/gdCore';
import {
  ANIM_RIG_BUILDER_GD,
  CAMERA_AND_CONTROLLER_BUILDER_GD,
  GLB_ANIMATION_MERGER_GD,
  INPUT_MAP_BUILDER_GD,
  WEAPON_RIG_BUILDER_GD,
} from './godotPlugin/gdMergersAndBuilders';
import { GRIP_DOCK_GD, WEB_SERVER_GD } from './godotPlugin/gdWebServerAndDock';
import { buildWebStudioHtml } from './godotPlugin/webStudioHtml';

export const GODOT_PLUGIN_ZIP_FILENAME = 'forgearm_godot47_grip_plugin.zip';
export const GODOT_PLUGIN_FOLDER = 'addons/forgearm_auto_grip';

export interface GodotPluginFileEntry {
  name: string;
  content: string;
}

export function buildGodotPluginZipFiles(): GodotPluginFileEntry[] {
  const prefix = GODOT_PLUGIN_FOLDER;
  return [
    { name: `${prefix}/plugin.cfg`, content: PLUGIN_CFG },
    { name: `${prefix}/plugin.gd`, content: PLUGIN_GD },
    { name: `${prefix}/glb_extras_reader.gd`, content: GLB_EXTRAS_READER_GD },
    { name: `${prefix}/rig_math_solver.gd`, content: RIG_MATH_SOLVER_GD },
    { name: `${prefix}/forgearm_grip_modifier.gd`, content: GRIP_MODIFIER_GD },
    { name: `${prefix}/glb_animation_merger.gd`, content: GLB_ANIMATION_MERGER_GD },
    { name: `${prefix}/input_map_builder.gd`, content: INPUT_MAP_BUILDER_GD },
    { name: `${prefix}/anim_rig_builder.gd`, content: ANIM_RIG_BUILDER_GD },
    { name: `${prefix}/weapon_rig_builder.gd`, content: WEAPON_RIG_BUILDER_GD },
    { name: `${prefix}/player_rig_builder.gd`, content: CAMERA_AND_CONTROLLER_BUILDER_GD },
    { name: `${prefix}/web_server.gd`, content: WEB_SERVER_GD },
    { name: `${prefix}/grip_dock.gd`, content: GRIP_DOCK_GD },
    { name: `${prefix}/web_ui.html`, content: buildWebStudioHtml() },
    { name: `${prefix}/README.md`, content: PLUGIN_README },
  ];
}

export function buildGodotPluginZip(): Uint8Array {
  const encoder = new TextEncoder();
  const entries: ZipEntryInput[] = buildGodotPluginZipFiles().map((file) => ({
    name: file.name,
    data: encoder.encode(file.content),
  }));
  return buildStoreZip(entries);
}
