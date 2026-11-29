import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGodotPluginZip,
  buildGodotPluginZipFiles,
  GODOT_PLUGIN_FOLDER,
  GODOT_PLUGIN_ZIP_FILENAME,
} from './godotPluginBuilder';
import { computeCrc32 } from './godotExporter';

interface ParsedZipEntry {
  name: string;
  data: Uint8Array;
  crc: number;
}

function parseStoreZip(zipBytes: Uint8Array): ParsedZipEntry[] {
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  const decoder = new TextDecoder();
  const entries: ParsedZipEntry[] = [];
  let pos = 0;

  while (pos + 4 <= zipBytes.byteLength) {
    const sig = view.getUint32(pos, true);
    if (sig !== 0x04034b50) break;
    const crc = view.getUint32(pos + 14, true);
    const compSize = view.getUint32(pos + 18, true);
    const uncompSize = view.getUint32(pos + 22, true);
    const nameLen = view.getUint16(pos + 26, true);
    const extraLen = view.getUint16(pos + 28, true);
    assert.equal(compSize, uncompSize);
    const nameStart = pos + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const name = decoder.decode(zipBytes.slice(nameStart, nameStart + nameLen));
    const data = zipBytes.slice(dataStart, dataStart + compSize);
    entries.push({ name, data, crc });
    pos = dataStart + compSize;
  }
  return entries;
}

test('buildGodotPluginZip creates valid PKZIP archive with all 14 Godot 4.7 addon files and CRCs', () => {
  assert.equal(GODOT_PLUGIN_ZIP_FILENAME, 'forgearm_godot47_grip_plugin.zip');
  const expectedFiles = buildGodotPluginZipFiles();
  assert.equal(expectedFiles.length, 14);

  const zipBytes = buildGodotPluginZip();
  assert.ok(zipBytes.byteLength > 20000);

  const parsed = parseStoreZip(zipBytes);
  assert.equal(parsed.length, expectedFiles.length);

  const expectedNames = [
    `${GODOT_PLUGIN_FOLDER}/plugin.cfg`,
    `${GODOT_PLUGIN_FOLDER}/plugin.gd`,
    `${GODOT_PLUGIN_FOLDER}/glb_extras_reader.gd`,
    `${GODOT_PLUGIN_FOLDER}/rig_math_solver.gd`,
    `${GODOT_PLUGIN_FOLDER}/forgearm_grip_modifier.gd`,
    `${GODOT_PLUGIN_FOLDER}/glb_animation_merger.gd`,
    `${GODOT_PLUGIN_FOLDER}/input_map_builder.gd`,
    `${GODOT_PLUGIN_FOLDER}/anim_rig_builder.gd`,
    `${GODOT_PLUGIN_FOLDER}/weapon_rig_builder.gd`,
    `${GODOT_PLUGIN_FOLDER}/player_rig_builder.gd`,
    `${GODOT_PLUGIN_FOLDER}/web_server.gd`,
    `${GODOT_PLUGIN_FOLDER}/grip_dock.gd`,
    `${GODOT_PLUGIN_FOLDER}/web_ui.html`,
    `${GODOT_PLUGIN_FOLDER}/README.md`,
  ];
  assert.deepEqual(
    parsed.map((e) => e.name),
    expectedNames
  );

  const decoder = new TextDecoder();
  for (let i = 0; i < parsed.length; i++) {
    assert.equal(computeCrc32(parsed[i].data), parsed[i].crc);
    assert.equal(decoder.decode(parsed[i].data), expectedFiles[i].content);
  }
});

test('RigMathSolver uses zero bone-name heuristics and builds rest-axis calibrations geometrically', () => {
  const files = Object.fromEntries(buildGodotPluginZipFiles().map((f) => [f.name, f.content]));
  const solverGd = files[`${GODOT_PLUGIN_FOLDER}/rig_math_solver.gd`];

  assert.match(solverGd, /class_name ForgeArmRigMathSolver/);
  assert.match(solverGd, /_find_lca/);
  assert.match(solverGd, /_solve_arm_joints/);
  assert.match(solverGd, /_classify_hand_fingers/);
  assert.match(solverGd, /_build_rig_calibrations/);
  assert.match(solverGd, /upper_body_indices/);
  assert.match(solverGd, /spine_chain/);
  assert.match(solverGd, /neck_chain/);
  assert.match(solverGd, /char_fwd\.cross\(char_up\)/);
  assert.match(solverGd, /_snap_cardinal_axis/);
  assert.ok(!solverGd.includes('get_bone_name'));
  assert.ok(!solverGd.includes('find_bone('));
  assert.ok(!solverGd.includes('mixamorig'));
});

test('Core plugin, GLB extras reader, and SkeletonModifier3D adhere strictly to Godot 4.7 APIs', () => {
  const files = Object.fromEntries(buildGodotPluginZipFiles().map((f) => [f.name, f.content]));

  const pluginCfg = files[`${GODOT_PLUGIN_FOLDER}/plugin.cfg`];
  assert.match(pluginCfg, /name="ForgeArm Auto-Grip"/);
  assert.match(pluginCfg, /version="3\.0\.0"/);
  assert.match(pluginCfg, /script="plugin\.gd"/);

  const pluginGd = files[`${GODOT_PLUGIN_FOLDER}/plugin.gd`];
  assert.match(pluginGd, /@tool/);
  assert.match(pluginGd, /extends EditorPlugin/);
  assert.match(pluginGd, /web_server\.gd/);
  assert.match(pluginGd, /add_child\(_web_server\)/);
  assert.match(pluginGd, /DOCK_SLOT_RIGHT_UL/);
  assert.ok(!pluginGd.includes('get_editor_interface()'));

  const readerGd = files[`${GODOT_PLUGIN_FOLDER}/glb_extras_reader.gd`];
  assert.match(readerGd, /0x46546C67/);
  assert.match(readerGd, /0x4E4F534A/);
  assert.match(readerGd, /bone_attach/);
  assert.match(readerGd, /hand_bone_rotations/);

  const modifierGd = files[`${GODOT_PLUGIN_FOLDER}/forgearm_grip_modifier.gd`];
  assert.match(modifierGd, /extends SkeletonModifier3D/);
  assert.match(modifierGd, /func _process_modification\(\) -> void:/);
  assert.match(modifierGd, /set_bone_global_pose/);
  assert.match(modifierGd, /set_bone_pose_rotation/);
  assert.match(modifierGd, /get_calibrated_bone_attach_transform/);
  assert.match(modifierGd, /pose_right_aim_arm: bool = false/);
  assert.match(modifierGd, /aim_align_weapon: bool = true/);
  assert.match(modifierGd, /aim_align_blend: float = 0\.98/);
  assert.match(modifierGd, /right_shoulder_aim_offset:\s*Vector3\s*=\s*Vector3\(0\.036,\s*-0\.105,\s*0\.255\)/);
  assert.match(modifierGd, /right_hip_aim_offset:\s*Vector3\s*=\s*Vector3\(0\.045,\s*-0\.155,\s*0\.285\)/);
  assert.match(modifierGd, /var pos_blend := eff_w/);
  assert.match(modifierGd, /_square_chest_to_aim/);
  assert.match(modifierGd, /weapon_offset_local/);
  assert.match(modifierGd, /is_aiming: bool = false/);
  assert.match(modifierGd, /forearm_twist_share: float = 0\.65/);
  assert.match(modifierGd, /_apply_upper_body_aim_offset/);
  assert.match(modifierGd, /_align_right_hand_to_aim/);
  assert.match(modifierGd, /_extract_twist_around_axis/);
  assert.ok(!modifierGd.includes('set_bone_global_pose_override'));
  assert.ok(!modifierGd.includes('mixamorig'));
  assert.ok(!modifierGd.includes('class_name'));
});

test('Mixamo GLB merger, AnimRig, WeaponRig, CameraRig, InputMap, WebServer & minimal Dock are complete', () => {
  const files = Object.fromEntries(buildGodotPluginZipFiles().map((f) => [f.name, f.content]));

  const mergerGd = files[`${GODOT_PLUGIN_FOLDER}/glb_animation_merger.gd`];
  assert.match(mergerGd, /class_name ForgeArmGlbMerger/);
  assert.match(mergerGd, /merge_character_and_animations/);
  assert.match(mergerGd, /FBXDocument/);
  assert.match(mergerGd, /_fbx_to_glb_bytes/);
  assert.match(mergerGd, /ImporterMeshInstance3D/);
  assert.match(mergerGd, /_convert_importer_meshes_to_mesh_instances/);
  assert.match(mergerGd, /_glb_has_skins/);
  assert.match(mergerGd, /_normalize_bone_key/);
  assert.match(mergerGd, /_is_generic_anim_token/);
  assert.match(mergerGd, /_resolve_clean_anim_name/);
  assert.match(mergerGd, /_is_root_or_hips_bone_key/);
  assert.match(mergerGd, /_compute_gltf_node_up_axis/);
  assert.match(mergerGd, /force_in_place: bool = true/);
  assert.match(mergerGd, /0x004E4942/);

  const animGd = files[`${GODOT_PLUGIN_FOLDER}/anim_rig_builder.gd`];
  assert.match(animGd, /class_name ForgeArmAnimRigBuilder/);
  assert.match(animGd, /auto_map_mixamo_animations/);
  assert.match(animGd, /AnimationNodeBlendSpace2D/);
  assert.match(animGd, /AnimationNodeStateMachine/);
  assert.match(animGd, /AnimationNodeOneShot/);
  assert.match(animGd, /Animation\.LOOP_LINEAR/);
  assert.match(animGd, /_strip_horizontal_root_motion/);
  assert.match(animGd, /_compute_skel_local_up/);
  assert.match(animGd, /turn_left/);
  assert.match(animGd, /turn_right/);

  const weaponGd = files[`${GODOT_PLUGIN_FOLDER}/weapon_rig_builder.gd`];
  assert.match(weaponGd, /class_name ForgeArmWeaponRigBuilder/);
  assert.match(weaponGd, /GPUParticles3D/);
  assert.match(weaponGd, /OmniLight3D/);
  assert.match(weaponGd, /AdsCameraAnchor/);
  assert.match(weaponGd, /enable_weapon_rig/);
  assert.match(weaponGd, /func toggle_rig\(\)/);
  assert.match(weaponGd, /take_over_path/);
  assert.match(weaponGd, /update_file\(WEAPON_CONTROLLER_PATH\)/);

  const playerGd = files[`${GODOT_PLUGIN_FOLDER}/player_rig_builder.gd`];
  assert.match(playerGd, /class_name ForgeArmPlayerRigBuilder/);
  assert.match(playerGd, /CamShoulderTPS/);
  assert.match(playerGd, /CamOrbitTPS/);
  assert.match(playerGd, /CamFPS/);
  assert.match(playerGd, /CamTopDown/);
  assert.match(playerGd, /CamChaseFixed/);
  assert.match(playerGd, /movement_basis_mode/);
  assert.match(playerGd, /facing_mode/);
  assert.match(playerGd, /free_run_aim_override/);
  assert.match(playerGd, /follow_camera_aim/);
  assert.match(playerGd, /cursor_aim/);
  assert.match(playerGd, /camera_planar/);
  assert.match(playerGd, /camera_strafe/);
  assert.match(playerGd, /movement_facing/);
  assert.match(playerGd, /enable_aim_offset/);
  assert.match(playerGd, /enable_turn_in_place/);
  assert.match(playerGd, /turn_in_place_deadzone_deg/);
  assert.match(playerGd, /_update_aim_offset_modifier/);
  assert.match(playerGd, /take_over_path/);
  assert.match(playerGd, /update_file\(PLAYER_CONTROLLER_PATH\)/);

  const inputGd = files[`${GODOT_PLUGIN_FOLDER}/input_map_builder.gd`];
  assert.match(inputGd, /class_name ForgeArmInputMapBuilder/);
  assert.match(inputGd, /ProjectSettings\.set_setting\("input\/"/);
  assert.match(inputGd, /InputMap\.load_from_project_settings\(\)/);
  assert.match(inputGd, /toggle_weapon_rig/);

  const serverGd = files[`${GODOT_PLUGIN_FOLDER}/web_server.gd`];
  assert.match(serverGd, /class_name ForgeArmWebServer/);
  assert.match(serverGd, /extends Node/);
  assert.match(serverGd, /TCPServer/);
  assert.match(serverGd, /DEFAULT_PORT := 8085/);
  assert.match(serverGd, /CANDIDATE_PORTS: Array\[int\] = \[8085/);
  assert.match(serverGd, /penguin\.linux\.test/);
  assert.match(serverGd, /_server\.listen\(candidate, "0\.0\.0\.0"\)/);
  assert.match(serverGd, /_server_v6\.listen\(candidate, "::1"\)/);
  assert.match(serverGd, /http:\/\/127\.0\.0\.1:%d/);
  assert.match(serverGd, /get_partial_data/);
  assert.match(serverGd, /client\["rx"\] = rx/);
  assert.match(serverGd, /put_partial_data/);
  assert.match(serverGd, /\/api\/upload/);
  assert.match(serverGd, /ZIPReader/);
  assert.match(serverGd, /_extract_uploaded_zip/);
  assert.match(serverGd, /\/api\/build-merged-glb/);
  assert.match(serverGd, /\/api\/build-player-scene/);
  assert.match(serverGd, /\/api\/attach-weapon/);
  assert.match(serverGd, /\/api\/build-all/);
  assert.match(serverGd, /VisualRoot/);
  assert.match(serverGd, /_compute_node_scale_to_root/);
  assert.match(serverGd, /_ensure_grip_modifier_script/);
  assert.match(serverGd, /GRIP_MODIFIER_RUNTIME_PATH/);
  assert.match(serverGd, /_last_scan_msec/);
  assert.match(serverGd, /update_file\(GRIP_MODIFIER_RUNTIME_PATH\)/);
  assert.match(serverGd, /reload_scene_from_path/);
  assert.match(serverGd, /aim_align_weapon/);
  assert.ok(serverGd.indexOf('skeleton.add_child(mod)') < serverGd.indexOf('skeleton.add_child(attach)'));
  assert.match(serverGd, /atan2\(char_fwd\.x, -char_fwd\.z\)/);
  assert.ok(!serverGd.includes('get_editor_interface()'));

  const dockGd = files[`${GODOT_PLUGIN_FOLDER}/grip_dock.gd`];
  assert.match(dockGd, /Host Web UI/);
  assert.match(dockGd, /Copy URL/);
  assert.match(dockGd, /http:\/\/127\.0\.0\.1:8085/);
  assert.match(dockGd, /PackedStringArray/);
  assert.match(dockGd, /bind_server\(server: Node\)/);
  assert.match(dockGd, /DisplayServer\.clipboard_set/);
  assert.ok(!dockGd.includes('EditorFileDialog'));

  const webHtml = files[`${GODOT_PLUGIN_FOLDER}/web_ui.html`];
  assert.match(webHtml, /<!doctype html>/i);
  assert.match(webHtml, /Character Mixamo Pack/);
  assert.match(webHtml, /Player Scene &amp; Presets/);
  assert.match(webHtml, /Add Weapon to Player/);
  assert.match(webHtml, /chkMergeInPlace/);
  assert.match(webHtml, /chkAnimInPlace/);
  assert.match(webHtml, /chkAimOffsetTurnInPlace/);
  assert.match(webHtml, /chkAimAlignWeapon/);
  assert.match(webHtml, /turnDeadzoneInput/);
  assert.match(webHtml, /force_in_place/);
  assert.match(webHtml, /accept="\.fbx,\.glb,\.gltf,\.zip"/);
  assert.match(webHtml, /accept="\.zip,\.fbx,\.glb,\.gltf"/);
  assert.match(webHtml, /extracted_paths/);
  assert.match(webHtml, /facingMode/);
  assert.match(webHtml, /movementBasisMode/);
  assert.match(webHtml, /\/api\/build-merged-glb/);
  assert.match(webHtml, /\/api\/build-player-scene/);
  assert.match(webHtml, /\/api\/attach-weapon/);

  const scriptMatch = webHtml.match(/<script>([\s\S]*)<\/script>/);
  assert.ok(scriptMatch && scriptMatch[1], 'web_ui.html should contain an inline script block');
  assert.doesNotThrow(() => new Function(scriptMatch[1]));
});
