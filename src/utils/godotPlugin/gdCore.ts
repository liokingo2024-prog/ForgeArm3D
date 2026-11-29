export const PLUGIN_CFG = `[plugin]

name="ForgeArm Auto-Grip"
description="Full Godot 4.7 Web-Hosted Character, Mixamo Pack Merger, AnimationTree, Weapon Rig (Muzzle Flash/Recoil/ADS), Multi-Camera & InputMap Automation Suite."
author="ForgeArm 3D"
version="3.0.0"
script="plugin.gd"
`;

export const PLUGIN_GD = `@tool
extends EditorPlugin

const DOCK_SCRIPT := preload("res://addons/forgearm_auto_grip/grip_dock.gd")
const WEB_SERVER_SCRIPT := preload("res://addons/forgearm_auto_grip/web_server.gd")

var _dock: Control = null
var _web_server: Node = null


func _enter_tree() -> void:
\t_web_server = WEB_SERVER_SCRIPT.new()
\t_web_server.name = "ForgeArmWebServer"
\tadd_child(_web_server)
\t_dock = DOCK_SCRIPT.new()
\t_dock.name = "ForgeArm Studio"
\t_dock.bind_server(_web_server)
\tadd_control_to_dock(DOCK_SLOT_RIGHT_UL, _dock)
\tadd_tool_menu_item("ForgeArm Studio...", _on_tool_menu_pressed)
\t_web_server.start_hosting()
\t_dock.sync_server_state()


func _exit_tree() -> void:
\tremove_tool_menu_item("ForgeArm Studio...")
\tif _web_server != null:
\t\t_web_server.stop_hosting()
\t\tif _web_server.get_parent() == self:
\t\t\tremove_child(_web_server)
\t\t_web_server.queue_free()
\t\t_web_server = null
\tif _dock != null:
\t\tremove_control_from_docks(_dock)
\t\t_dock.queue_free()
\t\t_dock = null


func _on_tool_menu_pressed() -> void:
\tif _dock != null:
\t\t_dock.show()
\t\tvar parent := _dock.get_parent()
\t\tif parent is TabContainer:
\t\t\t(parent as TabContainer).current_tab = _dock.get_index()
`;

export const GLB_EXTRAS_READER_GD = `@tool
class_name ForgeArmGlbExtrasReader
extends RefCounted

## Reads ForgeArm 3D's embedded glTF extras (bone_attach + hand_bone_rotations + sockets)
## directly from a .glb binary JSON chunk, with .gltf and sidecar .json fallback.

const GLB_MAGIC := 0x46546C67 # "glTF"
const GLB_CHUNK_JSON := 0x4E4F534A # "JSON"


static func read_weapon_metadata(path: String) -> Dictionary:
\tif path.is_empty():
\t\treturn {"ok": false, "error": "Weapon path is empty."}

\tvar abs_path: String = ProjectSettings.globalize_path(path) if path.begins_with("res://") else path
\tif not FileAccess.file_exists(abs_path):
\t\treturn {"ok": false, "error": "File not found: %s" % path}

\tvar ext := abs_path.get_extension().to_lower()
\tif ext == "glb":
\t\tvar glb_res := _read_from_glb_binary(abs_path)
\t\tif glb_res.get("ok", false):
\t\t\treturn glb_res
\telif ext == "gltf":
\t\tvar txt := FileAccess.get_file_as_string(abs_path)
\t\tvar parsed: Variant = JSON.parse_string(txt)
\t\tif parsed is Dictionary:
\t\t\tvar found := _extract_from_gltf_dict(parsed as Dictionary)
\t\t\tif not found.is_empty():
\t\t\t\treturn {"ok": true, "source": "gltf_json", "metadata": found}
\telif ext == "json":
\t\tvar txt := FileAccess.get_file_as_string(abs_path)
\t\tvar parsed: Variant = JSON.parse_string(txt)
\t\tif parsed is Dictionary and _is_valid_metadata(parsed as Dictionary):
\t\t\treturn {"ok": true, "source": "json", "metadata": parsed}

\tvar sidecar_path := abs_path.get_basename() + ".json"
\tif FileAccess.file_exists(sidecar_path):
\t\tvar side_txt := FileAccess.get_file_as_string(sidecar_path)
\t\tvar side_parsed: Variant = JSON.parse_string(side_txt)
\t\tif side_parsed is Dictionary and _is_valid_metadata(side_parsed as Dictionary):
\t\t\treturn {"ok": true, "source": "sidecar_json", "metadata": side_parsed}

\treturn {
\t\t"ok": false,
\t\t"error": "No ForgeArm bone_attach / hand_bone_rotations metadata found inside %s." % path.get_file()
\t}


static func _read_from_glb_binary(abs_path: String) -> Dictionary:
\tvar bytes: PackedByteArray = FileAccess.get_file_as_bytes(abs_path)
\tif bytes.size() < 20:
\t\treturn {"ok": false, "error": "Invalid GLB header (file too small)."}

\tvar magic: int = bytes.decode_u32(0)
\tif magic != GLB_MAGIC:
\t\treturn {"ok": false, "error": "Not a valid binary .glb file."}

\tvar offset: int = 12
\twhile offset + 8 <= bytes.size():
\t\tvar chunk_len: int = bytes.decode_u32(offset)
\t\tvar chunk_type: int = bytes.decode_u32(offset + 4)
\t\tvar chunk_start: int = offset + 8
\t\tvar chunk_end: int = mini(chunk_start + chunk_len, bytes.size())
\t\tif chunk_type == GLB_CHUNK_JSON:
\t\t\tvar json_text: String = bytes.slice(chunk_start, chunk_end).get_string_from_utf8()
\t\t\tvar parsed: Variant = JSON.parse_string(json_text)
\t\t\tif parsed is Dictionary:
\t\t\t\tvar meta := _extract_from_gltf_dict(parsed as Dictionary)
\t\t\t\tif not meta.is_empty():
\t\t\t\t\treturn {"ok": true, "source": "glb_extras", "metadata": meta}
\t\t\t\treturn {"ok": false, "error": "GLB JSON chunk parsed, but lacks ForgeArm extras (re-export from ForgeArm 3D)."}
\t\tvar padded_len: int = (chunk_len + 3) & ~3
\t\toffset = chunk_start + padded_len

\treturn {"ok": false, "error": "GLB contains no JSON chunk."}


static func _extract_from_gltf_dict(gltf: Dictionary) -> Dictionary:
\tvar nodes: Variant = gltf.get("nodes", [])
\tif nodes is Array:
\t\tfor node_v in nodes:
\t\t\tif node_v is Dictionary:
\t\t\t\tvar extras: Variant = (node_v as Dictionary).get("extras", null)
\t\t\t\tif extras is Dictionary and _is_valid_metadata(extras as Dictionary):
\t\t\t\t\treturn extras as Dictionary

\tvar meshes: Variant = gltf.get("meshes", [])
\tif meshes is Array:
\t\tfor mesh_v in meshes:
\t\t\tif mesh_v is Dictionary:
\t\t\t\tvar extras: Variant = (mesh_v as Dictionary).get("extras", null)
\t\t\t\tif extras is Dictionary and _is_valid_metadata(extras as Dictionary):
\t\t\t\t\treturn extras as Dictionary

\treturn {}


static func _is_valid_metadata(d: Dictionary) -> bool:
\treturn d.has("bone_attach") and d.has("hand_bone_rotations")
`;

export const RIG_MATH_SOLVER_GD = `@tool
class_name ForgeArmRigMathSolver
extends RefCounted

## Purely topological, geometric, and bilateral-symmetry humanoid skeleton solver.
## Zero reliance on bone names: works with Mixamo, UE5 Mannequin, VRM, Rigify,
## custom bone naming, arbitrary world facings (+Z/-Z/+X/-X), arbitrary scales,
## inline twist bones, full bodies, or FPS arms-only rigs.


static func find_best_humanoid_skeleton(root: Node) -> Skeleton3D:
\tvar best_skel: Skeleton3D = null
\tvar best_score: float = -1.0
\tvar stack: Array[Node] = [root]

\twhile not stack.is_empty():
\t\tvar node := stack.pop_back()
\t\tif node is Skeleton3D:
\t\t\tvar skel := node as Skeleton3D
\t\t\tvar analysis := analyze_skeleton(skel)
\t\t\tvar score: float = float(analysis.get("score", 0.0))
\t\t\tif score > best_score:
\t\t\t\tbest_score = score
\t\t\t\tbest_skel = skel
\t\tfor child in node.get_children():
\t\t\tstack.append(child)

\treturn best_skel


static func compute_rest_globals(skeleton: Skeleton3D) -> Array[Transform3D]:
\tvar count := skeleton.get_bone_count()
\tvar globals: Array[Transform3D] = []
\tglobals.resize(count)
\tvar visited: Array[bool] = []
\tvisited.resize(count)
\tvisited.fill(false)

\tfor i in count:
\t\t_resolve_rest_global(skeleton, i, globals, visited)
\treturn globals


static func _resolve_rest_global(
\tskeleton: Skeleton3D,
\tidx: int,
\tglobals: Array[Transform3D],
\tvisited: Array[bool]
) -> Transform3D:
\tif visited[idx]:
\t\treturn globals[idx]
\tvar p := skeleton.get_bone_parent(idx)
\tvar rest := skeleton.get_bone_rest(idx)
\tif p >= 0:
\t\tglobals[idx] = _resolve_rest_global(skeleton, p, globals, visited) * rest
\telse:
\t\tglobals[idx] = rest
\tvisited[idx] = true
\treturn globals[idx]


static func analyze_skeleton(skeleton: Skeleton3D) -> Dictionary:
\tvar count := skeleton.get_bone_count()
\tif count < 4:
\t\treturn {"ok": false, "score": 0.0, "error": "Skeleton has too few bones (%d)." % count}

\tvar rest_g := compute_rest_globals(skeleton)
\tvar children: Array = []
\tchildren.resize(count)
\tfor i in count:
\t\tvar arr: Array[int] = []
\t\tchildren[i] = arr
\tfor i in count:
\t\tvar p := skeleton.get_bone_parent(i)
\t\tif p >= 0:
\t\t\t(children[p] as Array[int]).append(i)

\tvar bb_min := rest_g[0].origin
\tvar bb_max := rest_g[0].origin
\tfor i in range(1, count):
\t\tbb_min = bb_min.min(rest_g[i].origin)
\t\tbb_max = bb_max.max(rest_g[i].origin)
\tvar bb_size := bb_max - bb_min
\tvar char_scale := maxf(0.001, maxf(bb_size.x, maxf(bb_size.y, bb_size.z)))

\tvar hand_candidates: Array[Dictionary] = []
\tfor h in count:
\t\tvar ch: Array[int] = children[h]
\t\tvar finger_chains := _extract_finger_chains(h, children, rest_g, char_scale)
\t\tvar chain_depth_above := _ancestor_depth(skeleton, h)
\t\tif chain_depth_above < 2:
\t\t\tcontinue

\t\tvar f_count := finger_chains.size()
\t\tvar h_score := 0.0
\t\tif f_count >= 3 and f_count <= 6:
\t\t\th_score += 120.0 + float(mini(f_count, 5)) * 28.0
\t\t\tvar avg_len := 0.0
\t\t\tfor fc in finger_chains:
\t\t\t\tvar chain_arr: Array[int] = fc
\t\t\t\tavg_len += rest_g[h].origin.distance_to(rest_g[chain_arr[chain_arr.size() - 1]].origin)
\t\t\tavg_len /= float(f_count)
\t\t\tif avg_len > 0.22 * char_scale:
\t\t\t\th_score -= 90.0
\t\telif f_count == 2:
\t\t\th_score += 45.0
\t\telif ch.is_empty() or _all_tiny_leaves(h, ch, rest_g, char_scale):
\t\t\tif chain_depth_above >= 3:
\t\t\t\th_score += 12.0

\t\tif h_score > 0.0:
\t\t\thand_candidates.append({
\t\t\t\t"idx": h,
\t\t\t\t"score": h_score,
\t\t\t\t"fingers": finger_chains,
\t\t\t})

\tif hand_candidates.size() < 2:
\t\treturn {"ok": false, "score": float(count) * 0.1, "error": "Could not isolate symmetric arm pair."}

\tvar best_pair_score: float = -1e9
\tvar hand_a_info: Dictionary = {}
\tvar hand_b_info: Dictionary = {}
\tvar chest_idx: int = -1

\tfor i in hand_candidates.size():
\t\tfor j in range(i + 1, hand_candidates.size()):
\t\t\tvar ca := hand_candidates[i]
\t\t\tvar cb := hand_candidates[j]
\t\t\tvar ia: int = ca["idx"]
\t\t\tvar ib: int = cb["idx"]
\t\t\tvar lca := _find_lca(skeleton, ia, ib)
\t\t\tif lca < 0:
\t\t\t\tcontinue

\t\t\tvar path_a := _path_between(skeleton, lca, ia)
\t\t\tvar path_b := _path_between(skeleton, lca, ib)
\t\t\tif path_a.size() < 4 or path_b.size() < 4:
\t\t\t\tcontinue

\t\t\tvar len_a := _path_length(path_a, rest_g)
\t\t\tvar len_b := _path_length(path_b, rest_g)
\t\t\tvar len_ratio := minf(len_a, len_b) / maxf(0.0001, maxf(len_a, len_b))
\t\t\tif len_ratio < 0.65:
\t\t\t\tcontinue

\t\t\tvar dir_a := (rest_g[ia].origin - rest_g[lca].origin).normalized()
\t\t\tvar dir_b := (rest_g[ib].origin - rest_g[lca].origin).normalized()
\t\t\tvar opp_dot := dir_a.dot(dir_b)
\t\t\tvar lca_children: Array[int] = children[lca]
\t\t\tvar has_head_branch := lca_children.size() >= 3

\t\t\tvar p_score: float = float(ca["score"]) + float(cb["score"])
\t\t\tp_score += len_ratio * 80.0
\t\t\tp_score += (1.0 - opp_dot) * 40.0
\t\t\tp_score -= absf(float(path_a.size() - path_b.size())) * 20.0
\t\t\tif has_head_branch:
\t\t\t\tp_score += 55.0
\t\t\tvar fc_a := (ca["fingers"] as Array).size()
\t\t\tvar fc_b := (cb["fingers"] as Array).size()
\t\t\tif fc_a == fc_b and fc_a >= 3:
\t\t\t\tp_score += 65.0

\t\t\tif p_score > best_pair_score:
\t\t\t\tbest_pair_score = p_score
\t\t\t\thand_a_info = ca
\t\t\t\thand_b_info = cb
\t\t\t\tchest_idx = lca

\tif chest_idx < 0:
\t\treturn {"ok": false, "score": float(count) * 0.1, "error": "Could not locate upper chest LCA for arms."}

\tvar ha_idx: int = hand_a_info["idx"]
\tvar hb_idx: int = hand_b_info["idx"]
\tvar raw_path_a := _path_between(skeleton, chest_idx, ha_idx)
\tvar raw_path_b := _path_between(skeleton, chest_idx, hb_idx)

\tvar arm_a := _solve_arm_joints(raw_path_a, rest_g)
\tvar arm_b := _solve_arm_joints(raw_path_b, rest_g)

\tvar branch_a_root := raw_path_a[1]
\tvar branch_b_root := raw_path_b[1]
\tvar head_tip := _find_head_tip(chest_idx, branch_a_root, branch_b_root, children, rest_g)
\tvar pelvis_info := _find_pelvis_and_legs(skeleton, chest_idx, children, rest_g)
\tvar pelvis_idx: int = pelvis_info["pelvis_idx"]
\tvar leg_chains: Array = pelvis_info["legs"]

\tvar char_up := Vector3.UP
\tvar shoulder_a_pos := rest_g[arm_a[0]].origin
\tvar shoulder_b_pos := rest_g[arm_b[0]].origin
\tvar arm_span := (shoulder_b_pos - shoulder_a_pos).normalized()
\tvar shoulders_mid := (shoulder_a_pos + shoulder_b_pos) * 0.5

\tif leg_chains.size() >= 2:
\t\tvar ankles_mid := Vector3.ZERO
\t\tfor leg_v in leg_chains:
\t\t\tvar leg: Array[int] = leg_v
\t\t\tvar ank_i := leg[maxi(0, leg.size() - 2)]
\t\t\tankles_mid += rest_g[ank_i].origin
\t\tankles_mid /= float(leg_chains.size())
\t\tvar body_v := shoulders_mid - ankles_mid
\t\tif body_v.length_squared() > 0.0001:
\t\t\tchar_up = _snap_cardinal_axis(body_v.normalized(), 0.94)
\telif head_tip >= 0 and pelvis_idx >= 0 and head_tip != pelvis_idx:
\t\tvar full_v := rest_g[head_tip].origin - rest_g[pelvis_idx].origin
\t\tif full_v.length_squared() > 0.0001:
\t\t\tchar_up = _snap_cardinal_axis(full_v.normalized(), 0.94)
\telif pelvis_idx >= 0 and pelvis_idx != chest_idx:
\t\tvar spine_v := rest_g[chest_idx].origin - rest_g[pelvis_idx].origin
\t\tif spine_v.length_squared() > 0.0001:
\t\t\tchar_up = _snap_cardinal_axis(spine_v.normalized(), 0.94)
\telif head_tip >= 0 and head_tip != chest_idx:
\t\tvar neck_v := rest_g[head_tip].origin - rest_g[chest_idx].origin
\t\tif neck_v.length_squared() > 0.0001:
\t\t\tchar_up = _snap_cardinal_axis(neck_v.normalized(), 0.94)
\telse:
\t\tvar hands_mid := (rest_g[ha_idx].origin + rest_g[hb_idx].origin) * 0.5
\t\tvar approx_fwd := (hands_mid - shoulders_mid).normalized()
\t\tvar cand_up := approx_fwd.cross(arm_span).normalized()
\t\tif cand_up.length_squared() > 0.01:
\t\t\tchar_up = cand_up if cand_up.dot(Vector3.UP) >= 0.0 else -cand_up

\tvar lat_axis := (shoulder_b_pos - shoulder_a_pos)
\tlat_axis = (lat_axis - char_up * lat_axis.dot(char_up)).normalized()
\tif lat_axis.length_squared() < 0.01:
\t\tlat_axis = (rest_g[hb_idx].origin - rest_g[ha_idx].origin)
\t\tlat_axis = (lat_axis - char_up * lat_axis.dot(char_up)).normalized()

\tvar fingers_a := _classify_hand_fingers(ha_idx, hand_a_info["fingers"], rest_g)
\tvar fingers_b := _classify_hand_fingers(hb_idx, hand_b_info["fingers"], rest_g)

\tvar fwd_cand := char_up.cross(lat_axis).normalized()
\tvar fwd_vote := 0.0

\tfor leg_v in leg_chains:
\t\tvar leg: Array[int] = leg_v
\t\tif leg.size() >= 3:
\t\t\tvar ankle := rest_g[leg[leg.size() - 2]].origin
\t\t\tvar toe := rest_g[leg[leg.size() - 1]].origin
\t\t\tvar foot_dir := toe - ankle
\t\t\tfoot_dir -= char_up * foot_dir.dot(char_up)
\t\t\tif foot_dir.length() > 0.015 * char_scale:
\t\t\t\tfwd_vote += foot_dir.normalized().dot(fwd_cand) * 4.5
\t\tif leg.size() >= 3:
\t\t\tvar hip_p := rest_g[leg[0]].origin
\t\t\tvar knee_p := rest_g[leg[1]].origin
\t\t\tvar ankle_p := rest_g[leg[2]].origin
\t\t\tvar bend := knee_p - (hip_p + ankle_p) * 0.5
\t\t\tbend -= char_up * bend.dot(char_up)
\t\t\tif bend.length() > 0.005 * char_scale:
\t\t\t\tfwd_vote += bend.normalized().dot(fwd_cand) * 2.0

\tfor arm_t in [arm_a, arm_b]:
\t\tvar sp := rest_g[arm_t[0]].origin
\t\tvar ep := rest_g[arm_t[1]].origin
\t\tvar hp := rest_g[arm_t[2]].origin
\t\tvar ebend := ep - (sp + hp) * 0.5
\t\tebend -= char_up * ebend.dot(char_up)
\t\tif ebend.length() > 0.004 * char_scale:
\t\t\tfwd_vote -= ebend.normalized().dot(fwd_cand) * 2.5

\tfor pair in [[ha_idx, fingers_a], [hb_idx, fingers_b]]:
\t\tvar f_dict: Dictionary = pair[1]
\t\tif f_dict.has("thumb") and f_dict.has("pinky"):
\t\t\tvar t_chain: Array[int] = f_dict["thumb"]
\t\t\tvar pk_chain: Array[int] = f_dict["pinky"]
\t\t\tvar t_vec := rest_g[t_chain[t_chain.size() - 1]].origin - rest_g[pk_chain[0]].origin
\t\t\tt_vec -= char_up * t_vec.dot(char_up)
\t\t\tif t_vec.length() > 0.01 * char_scale:
\t\t\t\tfwd_vote += t_vec.normalized().dot(fwd_cand) * 2.2

\tif leg_chains.is_empty():
\t\tvar reach := (rest_g[ha_idx].origin + rest_g[hb_idx].origin) * 0.5 - (shoulder_a_pos + shoulder_b_pos) * 0.5
\t\treach -= char_up * reach.dot(char_up)
\t\tif reach.length() > 0.02 * char_scale:
\t\t\tfwd_vote += reach.normalized().dot(fwd_cand) * 5.0

\tif absf(fwd_vote) < 0.05:
\t\tfwd_vote = fwd_cand.dot(Vector3(0, 0, -1))

\tvar char_fwd := (fwd_cand if fwd_vote >= 0.0 else -fwd_cand).normalized()
\tvar char_right := char_fwd.cross(char_up).normalized()
\tvar char_left := -char_right

\tvar side_a := (shoulder_a_pos - chest_idx_origin(rest_g, chest_idx)).dot(char_right)
\tvar side_b := (shoulder_b_pos - chest_idx_origin(rest_g, chest_idx)).dot(char_right)
\tvar a_is_right := side_a >= side_b

\tvar right_arm: Array[int] = arm_a if a_is_right else arm_b
\tvar left_arm: Array[int] = arm_b if a_is_right else arm_a
\tvar right_fingers: Dictionary = fingers_a if a_is_right else fingers_b
\tvar left_fingers: Dictionary = fingers_b if a_is_right else fingers_a

\tvar calib_data := _build_rig_calibrations(right_arm[2], left_arm[2], right_fingers, left_fingers, rest_g)
\tvar palm_len_skel := _measure_palm_length(right_arm[2], right_fingers, rest_g)
\tvar final_score := best_pair_score + (40.0 if pelvis_idx >= 0 else 0.0) + float(mini(count, 100)) * 0.05

\t# Also collect upper-body descendant indices for partial animation blending (chest + above)
\tvar upper_body_indices := _collect_subtree(chest_idx, children)
\tvar neck_or_head := head_tip if head_tip >= 0 else chest_idx

\t# Topological spine chain (strictly above pelvis up to chest) & neck/head chain for AAA Aim Offset
\tvar spine_chain: Array[int] = []
\tif pelvis_idx >= 0 and pelvis_idx != chest_idx:
\t\tvar raw_spine := _path_between(skeleton, pelvis_idx, chest_idx)
\t\tfor si in range(1, raw_spine.size()):
\t\t\tspine_chain.append(raw_spine[si])
\tif spine_chain.is_empty():
\t\tspine_chain.append(chest_idx)

\tvar neck_chain: Array[int] = []
\tif head_tip >= 0 and head_tip != chest_idx:
\t\tvar raw_neck := _path_between(skeleton, chest_idx, head_tip)
\t\tfor ni in range(1, raw_neck.size()):
\t\t\tneck_chain.append(raw_neck[ni])

\treturn {
\t\t"ok": true,
\t\t"score": final_score,
\t\t"char_scale": char_scale,
\t\t"char_up": char_up,
\t\t"char_fwd": char_fwd,
\t\t"char_right": char_right,
\t\t"char_left": char_left,
\t\t"chest_idx": chest_idx,
\t\t"pelvis_idx": pelvis_idx,
\t\t"head_idx": neck_or_head,
\t\t"upper_body_indices": upper_body_indices,
\t\t"spine_chain": spine_chain,
\t\t"neck_chain": neck_chain,
\t\t"right_arm": right_arm,
\t\t"left_arm": left_arm,
\t\t"right_fingers": right_fingers,
\t\t"left_fingers": left_fingers,
\t\t"bone_indices": calib_data["bone_indices"],
\t\t"bone_calibs": calib_data["bone_calibs"],
\t\t"r_calib_right_hand": calib_data["r_calib_right_hand"],
\t\t"r_calib_left_hand": calib_data["r_calib_left_hand"],
\t\t"palm_len_skel": palm_len_skel,
\t\t"matched_finger_bones": (calib_data["bone_indices"] as Dictionary).size(),
\t\t"bb_min": bb_min,
\t\t"bb_max": bb_max,
\t}


static func _collect_subtree(root_idx: int, children: Array) -> Array[int]:
\tvar out: Array[int] = []
\tvar stack: Array[int] = [root_idx]
\twhile not stack.is_empty():
\t\tvar c := stack.pop_back()
\t\tout.append(c)
\t\tfor ch in (children[c] as Array[int]):
\t\t\tstack.append(ch)
\treturn out


static func chest_idx_origin(rest_g: Array[Transform3D], idx: int) -> Vector3:
\treturn rest_g[idx].origin


static func _ancestor_depth(skeleton: Skeleton3D, idx: int) -> int:
\tvar d := 0
\tvar cur := skeleton.get_bone_parent(idx)
\twhile cur >= 0:
\t\td += 1
\t\tcur = skeleton.get_bone_parent(cur)
\treturn d


static func _all_tiny_leaves(parent_idx: int, ch: Array[int], rest_g: Array[Transform3D], char_scale: float) -> bool:
\tfor c in ch:
\t\tif rest_g[c].origin.distance_to(rest_g[parent_idx].origin) > 0.08 * char_scale:
\t\t\treturn false
\treturn true


static func _extract_finger_chains(
\thand_idx: int,
\tchildren: Array,
\trest_g: Array[Transform3D],
\tchar_scale: float
) -> Array:
\tvar ch: Array[int] = children[hand_idx]
\tvar chains: Array = []
\tfor c in ch:
\t\tvar chain: Array[int] = []
\t\tvar cur := c
\t\twhile cur >= 0 and chain.size() < 5:
\t\t\tchain.append(cur)
\t\t\tvar sub: Array[int] = children[cur]
\t\t\tif sub.is_empty():
\t\t\t\tbreak
\t\t\tvar next_b := sub[0]
\t\t\tvar best_d := -1.0
\t\t\tfor s in sub:
\t\t\t\tvar d := rest_g[s].origin.distance_to(rest_g[cur].origin)
\t\t\t\tif d > best_d:
\t\t\t\t\tbest_d = d
\t\t\t\t\tnext_b = s
\t\t\tcur = next_b
\t\tif chain.size() >= 2:
\t\t\tvar seg_ok := true
\t\t\tfor k in range(1, chain.size()):
\t\t\t\tif rest_g[chain[k]].origin.distance_to(rest_g[chain[k - 1]].origin) > 0.14 * char_scale:
\t\t\t\t\tseg_ok = false
\t\t\t\t\tbreak
\t\t\tif seg_ok:
\t\t\t\tchains.append(chain)
\treturn chains


static func _find_lca(skeleton: Skeleton3D, a: int, b: int) -> int:
\tvar anc_a: Dictionary = {}
\tvar cur := a
\twhile cur >= 0:
\t\tanc_a[cur] = true
\t\tcur = skeleton.get_bone_parent(cur)
\tcur = b
\twhile cur >= 0:
\t\tif anc_a.has(cur):
\t\t\treturn cur
\t\tcur = skeleton.get_bone_parent(cur)
\treturn -1


static func _path_between(skeleton: Skeleton3D, ancestor: int, descendant: int) -> Array[int]:
\tvar rev: Array[int] = []
\tvar cur := descendant
\twhile cur >= 0:
\t\trev.append(cur)
\t\tif cur == ancestor:
\t\t\tbreak
\t\tcur = skeleton.get_bone_parent(cur)
\trev.reverse()
\treturn rev


static func _path_length(path: Array, rest_g: Array[Transform3D]) -> float:
\tvar total := 0.0
\tfor i in range(1, path.size()):
\t\ttotal += rest_g[int(path[i])].origin.distance_to(rest_g[int(path[i - 1])].origin)
\treturn total


static func _solve_arm_joints(path: Array[int], rest_g: Array[Transform3D]) -> Array[int]:
\tvar hand := path[path.size() - 1]
\tvar start_idx := 1 if path.size() >= 4 else 0
\tvar best_u := path[maxi(start_idx, path.size() - 3)]
\tvar best_f := path[path.size() - 2]
\tvar best_score := -1e9
\tvar full_len := maxf(0.0001, rest_g[path[start_idx]].origin.distance_to(rest_g[hand].origin))

\tfor ui in range(start_idx, path.size() - 2):
\t\tfor fi in range(ui + 1, path.size() - 1):
\t\t\tvar u := path[ui]
\t\t\tvar f := path[fi]
\t\t\tvar l1 := rest_g[u].origin.distance_to(rest_g[f].origin)
\t\t\tvar l2 := rest_g[f].origin.distance_to(rest_g[hand].origin)
\t\t\tif l1 <= 0.0001 or l2 <= 0.0001:
\t\t\t\tcontinue
\t\t\tvar ratio := minf(l1, l2) / maxf(l1, l2)
\t\t\tvar reach_cov := (l1 + l2) / full_len
\t\t\tvar sc := ratio * 2.0 + reach_cov * 1.5 - float(path.size() - 1 - fi) * 0.12
\t\t\tif sc > best_score:
\t\t\t\tbest_score = sc
\t\t\t\tbest_u = u
\t\t\t\tbest_f = f

\tvar out: Array[int] = [best_u, best_f, hand]
\treturn out


static func _find_head_tip(
\tchest_idx: int,
\tarm_root_a: int,
\tarm_root_b: int,
\tchildren: Array,
\trest_g: Array[Transform3D]
) -> int:
\tvar best_tip := -1
\tvar best_dist := 0.0
\tfor c in (children[chest_idx] as Array[int]):
\t\tif c == arm_root_a or c == arm_root_b:
\t\t\tcontinue
\t\tvar tip := _deepest_descendant(c, children, rest_g)
\t\tvar d := rest_g[tip].origin.distance_to(rest_g[chest_idx].origin)
\t\tif d > best_dist:
\t\t\tbest_dist = d
\t\t\tbest_tip = tip
\treturn best_tip


static func _deepest_descendant(node_idx: int, children: Array, rest_g: Array[Transform3D]) -> int:
\tvar best := node_idx
\tvar best_d := 0.0
\tvar stack: Array[int] = [node_idx]
\twhile not stack.is_empty():
\t\tvar cur := stack.pop_back()
\t\tvar d := rest_g[cur].origin.distance_to(rest_g[node_idx].origin)
\t\tif d > best_d:
\t\t\tbest_d = d
\t\t\tbest = cur
\t\tfor c in (children[cur] as Array[int]):
\t\t\tstack.append(c)
\treturn best


static func _find_pelvis_and_legs(
\tskeleton: Skeleton3D,
\tchest_idx: int,
\tchildren: Array,
\trest_g: Array[Transform3D]
) -> Dictionary:
\tvar spine_child := -1
\tvar cur := chest_idx
\twhile cur >= 0:
\t\tvar ch: Array[int] = children[cur]
\t\tvar other_chains: Array = []
\t\tfor c in ch:
\t\t\tif c == spine_child:
\t\t\t\tcontinue
\t\t\tvar leg_chain := _longest_leg_chain(c, children, rest_g)
\t\t\tif leg_chain.size() >= 3:
\t\t\t\tother_chains.append(leg_chain)
\t\tif other_chains.size() >= 2 and cur != chest_idx:
\t\t\tother_chains.sort_custom(func(a: Array, b: Array) -> bool:
\t\t\t\treturn _path_length(a, rest_g) > _path_length(b, rest_g)
\t\t\t)
\t\t\treturn {"pelvis_idx": cur, "legs": [other_chains[0], other_chains[1]]}
\t\tspine_child = cur
\t\tcur = skeleton.get_bone_parent(cur)
\treturn {"pelvis_idx": -1, "legs": []}


static func _longest_leg_chain(start_idx: int, children: Array, rest_g: Array[Transform3D]) -> Array[int]:
\tvar chain: Array[int] = []
\tvar cur := start_idx
\twhile cur >= 0 and chain.size() < 7:
\t\tchain.append(cur)
\t\tvar ch: Array[int] = children[cur]
\t\tif ch.is_empty():
\t\t\tbreak
\t\tvar best_c := ch[0]
\t\tvar best_len := -1.0
\t\tfor c in ch:
\t\t\tvar tip := _deepest_descendant(c, children, rest_g)
\t\t\tvar d := rest_g[tip].origin.distance_to(rest_g[cur].origin)
\t\t\tif d > best_len:
\t\t\t\tbest_len = d
\t\t\t\tbest_c = c
\t\tcur = best_c
\treturn chain


static func _classify_hand_fingers(hand_idx: int, chains: Array, rest_g: Array[Transform3D]) -> Dictionary:
\tif chains.is_empty():
\t\treturn {}

\tvar hand_pos := rest_g[hand_idx].origin
\tvar mean_root := Vector3.ZERO
\tfor fc_v in chains:
\t\tvar fc: Array[int] = fc_v
\t\tmean_root += rest_g[fc[0]].origin
\tmean_root /= float(chains.size())
\tvar palm_dir := (mean_root - hand_pos).normalized()
\tif palm_dir.length_squared() < 0.001:
\t\treturn {}

\tvar max_wrist_d := 0.0001
\tvar max_tip_d := 0.0001
\tfor fc_v in chains:
\t\tvar fc: Array[int] = fc_v
\t\tmax_wrist_d = maxf(max_wrist_d, hand_pos.distance_to(rest_g[fc[0]].origin))
\t\tmax_tip_d = maxf(max_tip_d, hand_pos.distance_to(rest_g[fc[fc.size() - 1]].origin))

\tvar thumb_idx := 0
\tvar best_thumb_score := -1e9
\tfor i in chains.size():
\t\tvar fc: Array[int] = chains[i]
\t\tvar wd := hand_pos.distance_to(rest_g[fc[0]].origin) / max_wrist_d
\t\tvar td := hand_pos.distance_to(rest_g[fc[fc.size() - 1]].origin) / max_tip_d
\t\tvar f_dir := (rest_g[fc[fc.size() - 1]].origin - rest_g[fc[0]].origin).normalized()
\t\tvar ang := acos(clampf(f_dir.dot(palm_dir), -1.0, 1.0)) / PI
\t\tvar score := (1.0 - wd) * 2.6 + (1.0 - td) * 1.4 + ang * 2.2
\t\tif score > best_thumb_score:
\t\t\tbest_thumb_score = score
\t\t\tthumb_idx = i

\tvar out: Dictionary = {}
\tvar thumb_chain: Array[int] = chains[thumb_idx]
\tout["thumb"] = thumb_chain

\tvar others: Array = []
\tfor i in chains.size():
\t\tif i != thumb_idx:
\t\t\tothers.append(chains[i])
\tif others.is_empty():
\t\treturn out

\tvar knuckle_center := Vector3.ZERO
\tvar mean_finger_dir := Vector3.ZERO
\tfor fc_v in others:
\t\tvar fc: Array[int] = fc_v
\t\tknuckle_center += rest_g[fc[0]].origin
\t\tmean_finger_dir += (rest_g[fc[fc.size() - 1]].origin - rest_g[fc[0]].origin).normalized()
\tknuckle_center /= float(others.size())
\tmean_finger_dir = mean_finger_dir.normalized()

\tvar thumb_ref := rest_g[thumb_chain[thumb_chain.size() - 1]].origin - knuckle_center
\tvar toward_thumb := (thumb_ref - mean_finger_dir * thumb_ref.dot(mean_finger_dir)).normalized()
\tif toward_thumb.length_squared() < 0.001:
\t\tvar r_ref := rest_g[thumb_chain[0]].origin - knuckle_center
\t\ttoward_thumb = (r_ref - mean_finger_dir * r_ref.dot(mean_finger_dir)).normalized()

\tothers.sort_custom(func(a: Array, b: Array) -> bool:
\t\tvar pa := (rest_g[int(a[0])].origin - knuckle_center).dot(toward_thumb)
\t\tvar pb := (rest_g[int(b[0])].origin - knuckle_center).dot(toward_thumb)
\t\treturn pa > pb
\t)

\tvar names := ["index", "middle", "ring", "pinky"]
\tif others.size() == 3:
\t\tnames = ["index", "middle", "pinky"]
\telif others.size() == 2:
\t\tnames = ["index", "middle"]
\telif others.size() == 1:
\t\tnames = ["index"]

\tfor k in mini(others.size(), names.size()):
\t\tout[names[k]] = others[k]

\treturn out


static func _build_rig_calibrations(
\tr_hand_idx: int,
\tl_hand_idx: int,
\tr_fingers: Dictionary,
\tl_fingers: Dictionary,
\trest_g: Array[Transform3D]
) -> Dictionary:
\tvar bone_indices: Dictionary = {}
\tvar bone_calibs: Dictionary = {}

\tvar r_canon_hand := _compute_hand_canonical_basis(r_hand_idx, r_fingers, true, rest_g)
\tvar l_canon_hand := _compute_hand_canonical_basis(l_hand_idx, l_fingers, false, rest_g)

\tvar r_actual_hand := rest_g[r_hand_idx].basis.orthonormalized()
\tvar l_actual_hand := rest_g[l_hand_idx].basis.orthonormalized()

\tvar r_calib_right := (r_canon_hand.inverse() * r_actual_hand).orthonormalized()
\tvar r_calib_left := (l_canon_hand.inverse() * l_actual_hand).orthonormalized()

\tbone_indices["RightHand"] = r_hand_idx
\tbone_indices["LeftHand"] = l_hand_idx
\tbone_calibs["RightHand"] = r_calib_right
\tbone_calibs["LeftHand"] = r_calib_left

\t_calibrate_hand_fingers("RightHand", r_fingers, r_canon_hand, rest_g, bone_indices, bone_calibs)
\t_calibrate_hand_fingers("LeftHand", l_fingers, l_canon_hand, rest_g, bone_indices, bone_calibs)

\treturn {
\t\t"bone_indices": bone_indices,
\t\t"bone_calibs": bone_calibs,
\t\t"r_calib_right_hand": r_calib_right,
\t\t"r_calib_left_hand": r_calib_left,
\t}


static func _compute_hand_canonical_basis(
\thand_idx: int,
\tfingers: Dictionary,
\tis_right: bool,
\trest_g: Array[Transform3D]
) -> Basis:
\tvar actual := rest_g[hand_idx].basis.orthonormalized()
\tvar h_pos := rest_g[hand_idx].origin

\tvar y_axis := actual.y
\tif fingers.has("middle"):
\t\tvar m_c: Array[int] = fingers["middle"]
\t\ty_axis = (rest_g[m_c[0]].origin - h_pos).normalized()
\telif not fingers.is_empty():
\t\tvar avg := Vector3.ZERO
\t\tfor fc_v in fingers.values():
\t\t\tvar fc: Array[int] = fc_v
\t\t\tavg += rest_g[fc[0]].origin - h_pos
\t\tif avg.length_squared() > 0.0001:
\t\t\ty_axis = avg.normalized()

\tvar x_hint := actual.x
\tif fingers.has("index") and fingers.has("pinky"):
\t\tvar idx_p := rest_g[(fingers["index"] as Array[int])[0]].origin
\t\tvar pnk_p := rest_g[(fingers["pinky"] as Array[int])[0]].origin
\t\tx_hint = (idx_p - pnk_p) if is_right else (pnk_p - idx_p)
\telif fingers.has("thumb") and fingers.has("pinky"):
\t\tvar thm_p := rest_g[(fingers["thumb"] as Array[int])[0]].origin
\t\tvar pnk_p := rest_g[(fingers["pinky"] as Array[int])[0]].origin
\t\tx_hint = (thm_p - pnk_p) if is_right else (pnk_p - thm_p)

\tvar x_axis := (x_hint - y_axis * x_hint.dot(y_axis)).normalized()
\tif x_axis.length_squared() < 0.0001:
\t\tx_axis = (actual.x - y_axis * actual.x.dot(y_axis)).normalized()
\tvar z_axis := x_axis.cross(y_axis).normalized()
\tx_axis = y_axis.cross(z_axis).normalized()
\treturn Basis(x_axis, y_axis, z_axis).orthonormalized()


static func _calibrate_hand_fingers(
\tside_prefix: String,
\tfingers: Dictionary,
\tcanon_hand: Basis,
\trest_g: Array[Transform3D],
\tbone_indices: Dictionary,
\tbone_calibs: Dictionary
) -> void:
\tvar title_map := {
\t\t"thumb": "Thumb",
\t\t"index": "Index",
\t\t"middle": "Middle",
\t\t"ring": "Ring",
\t\t"pinky": "Pinky",
\t}

\tvar palm_center := Vector3.ZERO
\tvar palm_cnt := 0
\tfor k in ["index", "middle", "ring", "pinky"]:
\t\tif fingers.has(k):
\t\t\tpalm_center += rest_g[(fingers[k] as Array[int])[0]].origin
\t\t\tpalm_cnt += 1
\tif palm_cnt > 0:
\t\tpalm_center /= float(palm_cnt)

\tfor f_key in fingers.keys():
\t\tvar f_title := str(title_map.get(f_key, ""))
\t\tif f_title.is_empty():
\t\t\tcontinue
\t\tvar chain: Array[int] = fingers[f_key]
\t\tfor p_i in mini(4, chain.size()):
\t\t\tvar b_idx := chain[p_i]
\t\t\tvar canon_key := "%s%s%d" % [side_prefix, f_title, p_i + 1]
\t\t\tbone_indices[canon_key] = b_idx

\t\t\tvar b_pos := rest_g[b_idx].origin
\t\t\tvar b_actual := rest_g[b_idx].basis.orthonormalized()
\t\t\tvar y_ax := b_actual.y.normalized()
\t\t\tif p_i + 1 < chain.size():
\t\t\t\tvar seg_next := rest_g[chain[p_i + 1]].origin - b_pos
\t\t\t\tif seg_next.length_squared() > 1e-8:
\t\t\t\t\ty_ax = seg_next.normalized()
\t\t\telif p_i > 0:
\t\t\t\tvar seg_prev := b_pos - rest_g[chain[p_i - 1]].origin
\t\t\t\tif seg_prev.length_squared() > 1e-8:
\t\t\t\t\ty_ax = seg_prev.normalized()

\t\t\tvar z_hint := canon_hand.z
\t\t\tif f_key == "thumb" and palm_cnt > 0:
\t\t\t\tvar across := palm_center - rest_g[chain[0]].origin
\t\t\t\tif across.length_squared() > 1e-8:
\t\t\t\t\tz_hint = (across.normalized() * 0.85 + canon_hand.z * 0.45).normalized()

\t\t\tvar z_ax := z_hint - y_ax * z_hint.dot(y_ax)
\t\t\tif z_ax.length_squared() < 1e-4:
\t\t\t\tz_ax = canon_hand.z - y_ax * canon_hand.z.dot(y_ax)
\t\t\tif z_ax.length_squared() < 1e-4:
\t\t\t\tz_ax = canon_hand.x - y_ax * canon_hand.x.dot(y_ax)
\t\t\tif z_ax.length_squared() < 1e-4:
\t\t\t\tvar fb := Vector3.UP if absf(y_ax.y) < 0.9 else Vector3.RIGHT
\t\t\t\tz_ax = fb - y_ax * fb.dot(y_ax)
\t\t\tz_ax = z_ax.normalized()
\t\t\tvar x_ax := y_ax.cross(z_ax).normalized()
\t\t\tz_ax = x_ax.cross(y_ax).normalized()
\t\t\tvar b_canon := Basis(x_ax, y_ax, z_ax).orthonormalized()

\t\t\tbone_calibs[canon_key] = (b_canon.inverse() * b_actual).orthonormalized()


static func _snap_cardinal_axis(v: Vector3, threshold: float = 0.94) -> Vector3:
\tvar cardinals := [
\t\tVector3.UP, Vector3.DOWN,
\t\tVector3.FORWARD, Vector3.BACK,
\t\tVector3.RIGHT, Vector3.LEFT,
\t]
\tvar best := v
\tvar best_d := threshold
\tfor c in cardinals:
\t\tvar d := v.dot(c)
\t\tif d > best_d:
\t\t\tbest_d = d
\t\t\tbest = c
\treturn best.normalized()


static func _measure_palm_length(
\thand_idx: int,
\tfingers: Dictionary,
\trest_g: Array[Transform3D]
) -> float:
\tvar h_pos := rest_g[hand_idx].origin
\tif fingers.has("middle"):
\t\treturn h_pos.distance_to(rest_g[(fingers["middle"] as Array[int])[0]].origin)
\tif not fingers.is_empty():
\t\tvar total := 0.0
\t\tfor fc_v in fingers.values():
\t\t\tvar fc: Array[int] = fc_v
\t\t\ttotal += h_pos.distance_to(rest_g[fc[0]].origin)
\t\treturn total / float(fingers.size())
\treturn 0.077
`;

export const GRIP_MODIFIER_GD = `@tool
extends SkeletonModifier3D

## Name-independent SkeletonModifier3D for Godot 4.7.
## Uses topological & geometric rig mapping (bone indices + rest-axis calibration bases):
## 1) Optional right-arm aim-ready pose (static / T-pose / A-pose / non-Mixamo rigs)
## 2) Scale-compensated Left-Arm 2-bone IK snapping LeftHand cleanly onto the forend
## 3) Hierarchical metacarpal-safe finger orientation solving using bone_forward/bone_normal + R_calib

@export var enabled: bool = true
@export_range(0.0, 1.0, 0.01) var grip_blend: float = 1.0
@export var weapon_id: String = ""
@export var weapon_name: String = ""

@export_group("Automation Toggles")
@export var pose_right_aim_arm: bool = false
@export var aim_align_weapon: bool = true
@export_range(0.0, 1.0, 0.01) var aim_align_blend: float = 0.98
@export_range(0.0, 0.85, 0.01) var forearm_twist_share: float = 0.65
@export var solve_left_arm_ik: bool = true
@export var pose_right_fingers: bool = true
@export var pose_left_fingers: bool = true
@export var auto_calibrate_bone_axes: bool = true

@export_group("AAA Aim Offset & Turn-In-Place")
@export var aim_offset_enabled: bool = true
@export var aim_yaw_deg: float = 0.0
@export var aim_pitch_deg: float = 0.0
@export var weapon_aim_yaw_bias_deg: float = 0.0
@export var weapon_aim_pitch_bias_deg: float = 0.0
@export var is_aiming: bool = false
@export var is_sprinting: bool = false

@export_group("Solved Rig Indices (Name-Independent)")
@export var char_up: Vector3 = Vector3.UP
@export var char_fwd: Vector3 = Vector3(0, 0, -1)
@export var char_right: Vector3 = Vector3.RIGHT
@export var right_arm_indices: Array[int] = []
@export var left_arm_indices: Array[int] = []
@export var spine_chain_indices: Array[int] = []
@export var neck_chain_indices: Array[int] = []
@export var bone_indices: Dictionary = {}
@export var bone_calibs: Dictionary = {}
@export var r_calib_right_hand: Basis = Basis.IDENTITY
@export var r_calib_left_hand: Basis = Basis.IDENTITY
@export var elbow_pole_offset: Vector3 = Vector3(-0.55, -0.75, 0.35)
@export var right_shoulder_aim_offset: Vector3 = Vector3(0.036, -0.105, 0.255)
@export var right_hip_aim_offset: Vector3 = Vector3(0.045, -0.155, 0.285)
@export var weapon_offset_local: Vector3 = Vector3.ZERO

@export_group("Embedded Weapon Grip Data")
@export var bone_attach_data: Dictionary = {}
@export var left_wrist_weapon_pos: Vector3 = Vector3.ZERO
@export var left_wrist_weapon_quat: Quaternion = Quaternion.IDENTITY
@export var weapon_finger_bases: Dictionary = {}
@export var finger_local_quats: Dictionary = {}


func apply_rig_and_weapon(analysis: Dictionary, meta: Dictionary) -> void:
\tweapon_id = str(meta.get("weapon_id", ""))
\tweapon_name = str(meta.get("name", weapon_id))

\tif analysis.get("ok", false):
\t\tchar_up = analysis.get("char_up", Vector3.UP)
\t\tchar_fwd = analysis.get("char_fwd", Vector3(0, 0, -1))
\t\tchar_right = analysis.get("char_right", Vector3.RIGHT)
\t\tvar ra: Array[int] = []
\t\tra.assign(analysis.get("right_arm", []))
\t\tright_arm_indices = ra
\t\tvar la: Array[int] = []
\t\tla.assign(analysis.get("left_arm", []))
\t\tleft_arm_indices = la
\t\tvar sc: Array[int] = []
\t\tsc.assign(analysis.get("spine_chain", []))
\t\tspine_chain_indices = sc
\t\tvar nc: Array[int] = []
\t\tnc.assign(analysis.get("neck_chain", []))
\t\tneck_chain_indices = nc
\t\tbone_indices = (analysis.get("bone_indices", {}) as Dictionary).duplicate(true)
\t\tbone_calibs = (analysis.get("bone_calibs", {}) as Dictionary).duplicate(true)
\t\tr_calib_right_hand = analysis.get("r_calib_right_hand", Basis.IDENTITY)
\t\tr_calib_left_hand = analysis.get("r_calib_left_hand", Basis.IDENTITY)

\tvar attach_v: Variant = meta.get("bone_attach", {})
\tif attach_v is Dictionary:
\t\tbone_attach_data = (attach_v as Dictionary).duplicate(true)

\tvar hbr_v: Variant = meta.get("hand_bone_rotations", {})
\tif hbr_v is Dictionary:
\t\tvar hbr := hbr_v as Dictionary
\t\tvar lw_v: Variant = hbr.get("left_wrist", {})
\t\tif lw_v is Dictionary:
\t\t\tvar lw := lw_v as Dictionary
\t\t\tleft_wrist_weapon_pos = _arr_to_vec3(lw.get("world_position", [0.0, 0.0, 0.0]))
\t\t\tleft_wrist_weapon_quat = _arr_to_quat(lw.get("world_quaternion", [0.0, 0.0, 0.0, 1.0]))

\t\tvar parsed_quats: Dictionary = {}
\t\tvar parsed_bases: Dictionary = {}
\t\tvar bones_v: Variant = hbr.get("bones", {})
\t\tif bones_v is Dictionary:
\t\t\tfor short_name_v in (bones_v as Dictionary).keys():
\t\t\t\tvar short_name := str(short_name_v)
\t\t\t\tif short_name == "RightHand" or short_name == "LeftHand":
\t\t\t\t\tcontinue
\t\t\t\tvar entry_v: Variant = (bones_v as Dictionary)[short_name_v]
\t\t\t\tif entry_v is Dictionary:
\t\t\t\t\tvar entry := entry_v as Dictionary
\t\t\t\t\tparsed_quats[short_name] = _arr_to_quat(entry.get("quaternion", [0.0, 0.0, 0.0, 1.0]))
\t\t\t\t\tvar fwd := _arr_to_vec3(entry.get("bone_forward", [0.0, 1.0, 0.0])).normalized()
\t\t\t\t\tvar palm := _arr_to_vec3(entry.get("bone_normal", [0.0, 0.0, 1.0])).normalized()
\t\t\t\t\tvar lat := fwd.cross(palm).normalized()
\t\t\t\t\tpalm = lat.cross(fwd).normalized()
\t\t\t\t\tparsed_bases[short_name] = Basis(lat, fwd, palm).orthonormalized()
\t\tfinger_local_quats = parsed_quats
\t\tweapon_finger_bases = parsed_bases


static func get_calibrated_bone_attach_transform(
\tattach_dict: Dictionary,
\tr_calib_r: Basis,
\tmeters_to_hand_units: float = 1.0
) -> Transform3D:
\tvar pos_m := _arr_to_vec3(attach_dict.get("weapon_offset_position", [0.0, 0.0, 0.0]))
\tvar quat := _arr_to_quat(attach_dict.get("weapon_offset_quaternion", [0.0, 0.0, 0.0, 1.0]))
\tvar r_inv := r_calib_r.orthonormalized().inverse()
\tvar rot_basis := (r_inv * Basis(quat)).orthonormalized().scaled(Vector3.ONE * meters_to_hand_units)
\tvar local_pos := r_inv * (pos_m * meters_to_hand_units)
\treturn Transform3D(rot_basis, local_pos)


func _process_modification() -> void:
\tif not enabled:
\t\treturn
\tvar skeleton: Skeleton3D = get_skeleton()
\tif skeleton == null:
\t\treturn

\tif right_arm_indices.size() < 3 or left_arm_indices.size() < 3 or spine_chain_indices.is_empty():
\t\tvar live_analysis := ForgeArmRigMathSolver.analyze_skeleton(skeleton)
\t\tif live_analysis.get("ok", false):
\t\t\tchar_up = live_analysis["char_up"]
\t\t\tchar_fwd = live_analysis["char_fwd"]
\t\t\tchar_right = live_analysis["char_right"]
\t\t\tright_arm_indices.assign(live_analysis["right_arm"])
\t\t\tleft_arm_indices.assign(live_analysis["left_arm"])
\t\t\tspine_chain_indices.assign(live_analysis.get("spine_chain", []))
\t\t\tneck_chain_indices.assign(live_analysis.get("neck_chain", []))
\t\t\tbone_indices = live_analysis["bone_indices"]
\t\t\tbone_calibs = live_analysis["bone_calibs"]
\t\t\tr_calib_right_hand = live_analysis["r_calib_right_hand"]
\t\t\tr_calib_left_hand = live_analysis["r_calib_left_hand"]
\t\telse:
\t\t\treturn

\t# 1. Square overly-bladed torso (e.g. Mixamo ~45 deg sideways Rifle_Aiming_Idle) so right shoulder faces target cleanly
\tif grip_blend > 0.001 and (aim_align_weapon or pose_right_aim_arm) and not is_sprinting:
\t\t_square_chest_to_aim(skeleton)

\t# 1b. AAA Upper-Body Aim Offset (spine yaw/pitch + head tracking while legs stay planted)
\tif aim_offset_enabled and (absf(aim_yaw_deg) > 0.05 or absf(aim_pitch_deg) > 0.05):
\t\t_apply_upper_body_aim_offset(skeleton)

\tif grip_blend <= 0.001:
\t\treturn

\tvar idx_r_upper := right_arm_indices[0]
\tvar idx_r_fore := right_arm_indices[1]
\tvar idx_r_hand := right_arm_indices[2]

\tvar idx_l_upper := left_arm_indices[0]
\tvar idx_l_fore := left_arm_indices[1]
\tvar idx_l_hand := left_arm_indices[2]

\tvar skel_scale := _get_uniform_scale(skeleton.global_transform.basis)
\tvar meters_to_skel := 1.0 / maxf(0.0001, skel_scale)

\tvar r_calib_r := r_calib_right_hand if auto_calibrate_bone_axes else Basis.IDENTITY
\tvar r_calib_l := r_calib_left_hand if auto_calibrate_bone_axes else Basis.IDENTITY
\tvar attach_pos_m := _arr_to_vec3(bone_attach_data.get("weapon_offset_position", [0.0, 0.0, 0.0]))
\tvar attach_quat := _arr_to_quat(bone_attach_data.get("weapon_offset_quaternion", [0.0, 0.0, 0.0, 1.0]))
\tvar attach_basis_m := Basis(attach_quat).orthonormalized()

\t# Compute live aim frame in Skeleton3D space so barrel tracks camera pitch & aim yaw cleanly
\tvar yaw_rad := deg_to_rad(clampf(aim_yaw_deg, -65.0, 65.0) + weapon_aim_yaw_bias_deg) if aim_offset_enabled else deg_to_rad(weapon_aim_yaw_bias_deg)
\tvar pitch_rad := deg_to_rad(clampf(aim_pitch_deg, -60.0, 60.0) + weapon_aim_pitch_bias_deg) if aim_offset_enabled else deg_to_rad(weapon_aim_pitch_bias_deg)
\tvar q_aim_yaw := Quaternion(char_up, yaw_rad)
\tvar aim_right_dir := (q_aim_yaw * char_right).normalized()
\tvar q_aim_pitch := Quaternion(aim_right_dir, pitch_rad)
\tvar cam_aim_fwd := (q_aim_pitch * q_aim_yaw * char_fwd).normalized()
\tvar cam_aim_up := aim_right_dir.cross(cam_aim_fwd).normalized()

\t# 2. Right Arm / Wrist Aim Alignment (prevents Mixamo Rifle_Aiming_Idle from tilting gun upward/across chest)
\tif pose_right_aim_arm and idx_r_hand >= 0:
\t\t_solve_right_aim_arm(skeleton, idx_r_upper, idx_r_fore, idx_r_hand, attach_basis_m, r_calib_r, meters_to_skel, cam_aim_fwd, aim_right_dir, cam_aim_up)
\telif aim_align_weapon and idx_r_hand >= 0:
\t\t_align_right_hand_to_aim(skeleton, idx_r_upper, idx_r_fore, idx_r_hand, attach_basis_m, r_calib_r, meters_to_skel, cam_aim_fwd, aim_right_dir, cam_aim_up)

\tvar g_r_hand := skeleton.get_bone_global_pose(idx_r_hand)
\tvar r_canon_skel := (g_r_hand.basis.orthonormalized() * r_calib_r.inverse()).orthonormalized()
\tvar t_weapon_skel_basis := (r_canon_skel * attach_basis_m).orthonormalized()
\tvar t_weapon_skel_origin := g_r_hand.origin + r_canon_skel * (attach_pos_m * meters_to_skel)

\t# 3. Left Arm 2-Bone IK with Forearm Twist Distribution (zero wrist corkscrew snap)
\tif solve_left_arm_ik and idx_l_hand >= 0:
\t\tvar l_goal_origin := t_weapon_skel_origin + t_weapon_skel_basis * (left_wrist_weapon_pos * meters_to_skel)
\t\tvar l_canon_basis := (t_weapon_skel_basis * Basis(left_wrist_weapon_quat)).orthonormalized()
\t\tvar l_actual_basis := (l_canon_basis * r_calib_l).orthonormalized()
\t\tvar pole_dir := (t_weapon_skel_basis * elbow_pole_offset).normalized()
\t\t_solve_two_bone_ik(
\t\t\tskeleton,
\t\t\tidx_l_upper,
\t\t\tidx_l_fore,
\t\t\tidx_l_hand,
\t\t\tTransform3D(l_actual_basis, l_goal_origin),
\t\t\tpole_dir,
\t\t\tgrip_blend
\t\t)

\t# 4. Hierarchical Finger Posing
\tif pose_right_fingers or pose_left_fingers:
\t\t_apply_calibrated_fingers(skeleton, t_weapon_skel_basis)


func _square_chest_to_aim(skeleton: Skeleton3D) -> void:
\tif right_arm_indices.is_empty() or left_arm_indices.is_empty() or spine_chain_indices.is_empty():
\t\treturn
\tvar idx_r_sh := right_arm_indices[0]
\tvar idx_l_sh := left_arm_indices[0]
\tvar bone_count := skeleton.get_bone_count()
\tif idx_r_sh < 0 or idx_r_sh >= bone_count or idx_l_sh < 0 or idx_l_sh >= bone_count:
\t\treturn

\tvar span := skeleton.get_bone_global_pose(idx_r_sh).origin - skeleton.get_bone_global_pose(idx_l_sh).origin
\tspan -= char_up * span.dot(char_up)
\tif span.length_squared() < 1e-6:
\t\treturn
\tvar blade_rad := atan2(-span.dot(char_fwd), maxf(0.001, span.dot(char_right)))
\tvar excess := blade_rad - clampf(blade_rad, -0.24, 0.24)
\tif absf(excess) < 0.02:
\t\treturn
\tvar corr_rad := clampf(excess * 0.85 * grip_blend, -0.62, 0.62)

\tvar s_cnt := spine_chain_indices.size()
\tvar s_step := corr_rad / float(s_cnt)
\tvar q_s := Quaternion(char_up, s_step)
\tfor idx in spine_chain_indices:
\t\tif idx < 0 or idx >= bone_count:
\t\t\tcontinue
\t\tvar g := skeleton.get_bone_global_pose(idx)
\t\tvar new_b := (Basis(q_s) * g.basis).orthonormalized().scaled(g.basis.get_scale())
\t\tskeleton.set_bone_global_pose(idx, Transform3D(new_b, g.origin))

\tvar n_cnt := neck_chain_indices.size()
\tif n_cnt > 0:
\t\tvar n_step := (-corr_rad * 0.85) / float(n_cnt)
\t\tvar q_n := Quaternion(char_up, n_step)
\t\tfor idx in neck_chain_indices:
\t\t\tif idx < 0 or idx >= bone_count:
\t\t\t\tcontinue
\t\t\tvar g := skeleton.get_bone_global_pose(idx)
\t\t\tvar new_b := (Basis(q_n) * g.basis).orthonormalized().scaled(g.basis.get_scale())
\t\t\tskeleton.set_bone_global_pose(idx, Transform3D(new_b, g.origin))


func _apply_upper_body_aim_offset(skeleton: Skeleton3D) -> void:
\tvar yaw_rad := deg_to_rad(clampf(aim_yaw_deg, -65.0, 65.0))
\tvar pitch_rad := deg_to_rad(clampf(aim_pitch_deg, -60.0, 60.0))
\tvar bone_count := skeleton.get_bone_count()

\tvar s_cnt := spine_chain_indices.size()
\tif s_cnt > 0:
\t\tvar spine_y_step := (yaw_rad * 0.72) / float(s_cnt)
\t\tvar spine_p_step := (pitch_rad * 0.65) / float(s_cnt)
\t\tfor idx in spine_chain_indices:
\t\t\tif idx < 0 or idx >= bone_count:
\t\t\t\tcontinue
\t\t\tvar g := skeleton.get_bone_global_pose(idx)
\t\t\tvar q_y := Quaternion(char_up, spine_y_step)
\t\t\tvar p_ax := (q_y * char_right).normalized()
\t\t\tvar q_p := Quaternion(p_ax, spine_p_step)
\t\t\tvar new_b := (Basis(q_p * q_y) * g.basis).orthonormalized().scaled(g.basis.get_scale())
\t\t\tskeleton.set_bone_global_pose(idx, Transform3D(new_b, g.origin))

\tvar n_cnt := neck_chain_indices.size()
\tif n_cnt > 0:
\t\tvar neck_y_step := (yaw_rad * 0.28) / float(n_cnt)
\t\tvar neck_p_step := (pitch_rad * 0.35) / float(n_cnt)
\t\tfor idx in neck_chain_indices:
\t\t\tif idx < 0 or idx >= bone_count:
\t\t\t\tcontinue
\t\t\tvar g := skeleton.get_bone_global_pose(idx)
\t\t\tvar q_y := Quaternion(char_up, neck_y_step)
\t\t\tvar p_ax := (q_y * char_right).normalized()
\t\t\tvar q_p := Quaternion(p_ax, neck_p_step)
\t\t\tvar new_b := (Basis(q_p * q_y) * g.basis).orthonormalized().scaled(g.basis.get_scale())
\t\t\tskeleton.set_bone_global_pose(idx, Transform3D(new_b, g.origin))


func _align_right_hand_to_aim(
\tskeleton: Skeleton3D,
\tidx_r_upper: int,
\tidx_r_fore: int,
\tidx_r_hand: int,
\tattach_basis_m: Basis,
\tr_calib_r: Basis,
\tmeters_to_skel: float,
\taim_fwd: Vector3,
\taim_right: Vector3,
\taim_up: Vector3
) -> void:
\tvar eff_w := clampf(aim_align_blend, 0.0, 1.0) * grip_blend * (0.25 if is_sprinting else 1.0)
\tif eff_w <= 0.001:
\t\treturn

\tvar weapon_target_basis := Basis(aim_right, aim_up, -aim_fwd).orthonormalized()
\tvar r_canon_target := (weapon_target_basis * attach_basis_m.inverse()).orthonormalized()
\tvar r_actual_target := (r_canon_target * r_calib_r).orthonormalized()

\t# Position right hand in shoulder-pocket (ADS) or right chest ready pocket (hip-fire)
\tvar pocket := (right_shoulder_aim_offset if is_aiming else right_hip_aim_offset) + weapon_offset_local
\tvar g_shoulder := skeleton.get_bone_global_pose(idx_r_upper)
\tvar g_hand_now := skeleton.get_bone_global_pose(idx_r_hand)
\tvar ideal_pos := (
\t\tg_shoulder.origin
\t\t+ aim_right * (pocket.x * meters_to_skel)
\t\t+ aim_up * (pocket.y * meters_to_skel)
\t\t+ aim_fwd * (pocket.z * meters_to_skel)
\t)
\tvar pos_blend := eff_w
\tvar blended_pos := g_hand_now.origin.lerp(ideal_pos, pos_blend)
\tvar r_pole := (aim_right * 0.65 - aim_up * 0.68 - aim_fwd * 0.30).normalized()
\t_solve_two_bone_ik(
\t\tskeleton,
\t\tidx_r_upper,
\t\tidx_r_fore,
\t\tidx_r_hand,
\t\tTransform3D(r_actual_target, blended_pos),
\t\tr_pole,
\t\teff_w
\t)


func _solve_right_aim_arm(
\tskeleton: Skeleton3D,
\tidx_r_upper: int,
\tidx_r_fore: int,
\tidx_r_hand: int,
\tattach_basis_m: Basis,
\tr_calib_r: Basis,
\tmeters_to_skel: float,
\taim_fwd: Vector3,
\taim_right: Vector3,
\taim_up: Vector3
) -> void:
\tvar pocket := (right_shoulder_aim_offset if is_aiming else right_hip_aim_offset) + weapon_offset_local
\tvar p_r_shoulder := skeleton.get_bone_global_pose(idx_r_upper).origin
\tvar target_pos := (
\t\tp_r_shoulder
\t\t+ aim_right * (pocket.x * meters_to_skel)
\t\t+ aim_up * (pocket.y * meters_to_skel)
\t\t+ aim_fwd * (pocket.z * meters_to_skel)
\t)
\tvar weapon_target_basis := Basis(aim_right, aim_up, -aim_fwd).orthonormalized()
\tvar r_canon_target := (weapon_target_basis * attach_basis_m.inverse()).orthonormalized()
\tvar r_actual_target := (r_canon_target * r_calib_r).orthonormalized()
\tvar r_pole := (aim_right * 0.65 - aim_up * 0.68 - aim_fwd * 0.30).normalized()

\t_solve_two_bone_ik(
\t\tskeleton,
\t\tidx_r_upper,
\t\tidx_r_fore,
\t\tidx_r_hand,
\t\tTransform3D(r_actual_target, target_pos),
\t\tr_pole,
\t\tgrip_blend
\t)


func _solve_two_bone_ik(
\tskeleton: Skeleton3D,
\tidx_upper: int,
\tidx_fore: int,
\tidx_hand: int,
\ttarget_xform: Transform3D,
\tpole_dir: Vector3,
\tweight: float = -1.0
) -> void:
\tvar w := grip_blend if weight < 0.0 else clampf(weight, 0.0, 1.0)
\tif w <= 0.001:
\t\treturn

\tvar g_upper := skeleton.get_bone_global_pose(idx_upper)
\tvar g_fore := skeleton.get_bone_global_pose(idx_fore)
\tvar g_hand := skeleton.get_bone_global_pose(idx_hand)

\tvar p_root := g_upper.origin
\tvar p_mid := g_fore.origin
\tvar p_end := g_hand.origin

\tvar l1 := p_root.distance_to(p_mid)
\tvar l2 := p_mid.distance_to(p_end)
\tif l1 <= 0.0001 or l2 <= 0.0001:
\t\treturn

\tvar to_target := target_xform.origin - p_root
\tvar dist := to_target.length()
\tif dist <= 0.0001:
\t\treturn

\tvar min_d := absf(l1 - l2) + 0.005 * maxf(l1, l2)
\tvar max_d := (l1 + l2) * 0.996
\tvar clamped_d := clampf(dist, min_d, max_d)
\tvar dir := to_target / dist
\tvar goal_pos := p_root + dir * clamped_d

\tvar bend_dir := pole_dir - dir * pole_dir.dot(dir)
\tif bend_dir.length_squared() < 0.0001:
\t\tbend_dir = (p_mid - p_root) - dir * (p_mid - p_root).dot(dir)
\tif bend_dir.length_squared() < 0.0001:
\t\tbend_dir = dir.cross(char_up)
\t\tif bend_dir.length_squared() < 0.0001:
\t\t\tbend_dir = dir.cross(char_right)
\tbend_dir = bend_dir.normalized()

\tvar cos_a := clampf((l1 * l1 + clamped_d * clamped_d - l2 * l2) / (2.0 * l1 * clamped_d), -1.0, 1.0)
\tvar sin_a := sqrt(maxf(0.0, 1.0 - cos_a * cos_a))
\tvar solved_mid := p_root + (dir * cos_a + bend_dir * sin_a) * l1

\tvar old_u_dir := (p_mid - p_root).normalized()
\tvar new_u_dir := (solved_mid - p_root).normalized()
\tvar q_u_delta := _shortest_arc(old_u_dir, new_u_dir)
\tvar u_scale := g_upper.basis.get_scale()
\tvar u_curr_q := g_upper.basis.orthonormalized().get_rotation_quaternion()
\tvar u_goal_q := (q_u_delta * u_curr_q).normalized()
\tvar u_blend_b := Basis(u_curr_q.slerp(u_goal_q, w)).scaled(u_scale)
\tskeleton.set_bone_global_pose(idx_upper, Transform3D(u_blend_b, p_root))

\tvar g_fore_2 := skeleton.get_bone_global_pose(idx_fore)
\tvar g_hand_2 := skeleton.get_bone_global_pose(idx_hand)
\tvar old_f_dir := (g_hand_2.origin - g_fore_2.origin).normalized()
\tvar new_f_dir := (goal_pos - g_fore_2.origin).normalized()
\tvar q_f_delta := _shortest_arc(old_f_dir, new_f_dir)
\tvar f_scale := g_fore_2.basis.get_scale()
\tvar f_curr_q := g_fore_2.basis.orthonormalized().get_rotation_quaternion()
\tvar f_goal_q := (q_f_delta * f_curr_q).normalized()
\tvar f_blend_q := f_curr_q.slerp(f_goal_q, w)
\tskeleton.set_bone_global_pose(idx_fore, Transform3D(Basis(f_blend_q).scaled(f_scale), g_fore_2.origin))

\t# Distribute wrist roll into forearm pronation/supination so the wrist never corkscrews
\tvar g_fore_post := skeleton.get_bone_global_pose(idx_fore)
\tvar g_hand_post := skeleton.get_bone_global_pose(idx_hand)
\tvar f_axis_vec := g_hand_post.origin - g_fore_post.origin
\tif f_axis_vec.length_squared() > 1e-6 and forearm_twist_share > 0.001:
\t\tvar f_axis := f_axis_vec.normalized()
\t\tvar h_post_q := g_hand_post.basis.orthonormalized().get_rotation_quaternion()
\t\tvar h_tgt_q := target_xform.basis.orthonormalized().get_rotation_quaternion()
\t\tif h_post_q.dot(h_tgt_q) < 0.0:
\t\t\th_tgt_q = -h_tgt_q
\t\tvar q_wrist_err := (h_tgt_q * h_post_q.inverse()).normalized()
\t\tvar q_twist := _extract_twist_around_axis(q_wrist_err, f_axis)
\t\tvar q_roll := Quaternion.IDENTITY.slerp(q_twist, clampf(forearm_twist_share, 0.0, 0.85) * w)
\t\tvar rolled_f_q := (q_roll * g_fore_post.basis.orthonormalized().get_rotation_quaternion()).normalized()
\t\tskeleton.set_bone_global_pose(idx_fore, Transform3D(Basis(rolled_f_q).scaled(g_fore_post.basis.get_scale()), g_fore_post.origin))

\tvar g_hand_3 := skeleton.get_bone_global_pose(idx_hand)
\tvar h_scale := g_hand_3.basis.get_scale()
\tvar h_curr_q := g_hand_3.basis.orthonormalized().get_rotation_quaternion()
\tvar h_goal_q := target_xform.basis.orthonormalized().get_rotation_quaternion()
\tif h_curr_q.dot(h_goal_q) < 0.0:
\t\th_goal_q = -h_goal_q
\tvar h_blend_b := Basis(h_curr_q.slerp(h_goal_q, w)).scaled(h_scale)
\tskeleton.set_bone_global_pose(idx_hand, Transform3D(h_blend_b, g_hand_3.origin))


func _apply_calibrated_fingers(skeleton: Skeleton3D, t_weapon_skel_basis: Basis) -> void:
\tvar fingers := ["Thumb", "Index", "Middle", "Ring", "Pinky"]
\tfor phalanx in [1, 2, 3, 4]:
\t\tfor side in ["Right", "Left"]:
\t\t\tif side == "Right" and not pose_right_fingers:
\t\t\t\tcontinue
\t\t\tif side == "Left" and not pose_left_fingers:
\t\t\t\tcontinue
\t\t\tfor f_title in fingers:
\t\t\t\tvar canon_key := "%sHand%s%d" % [side, f_title, phalanx]
\t\t\t\tif not bone_indices.has(canon_key):
\t\t\t\t\tcontinue
\t\t\t\tvar b_idx: int = int(bone_indices[canon_key])
\t\t\t\tif b_idx < 0 or b_idx >= skeleton.get_bone_count():
\t\t\t\t\tcontinue

\t\t\t\tvar curr_q := skeleton.get_bone_pose_rotation(b_idx).normalized()
\t\t\t\tvar goal_q := curr_q

\t\t\t\tif auto_calibrate_bone_axes and weapon_finger_bases.has(canon_key):
\t\t\t\t\tvar w_basis: Basis = weapon_finger_bases[canon_key]
\t\t\t\t\tvar r_cal: Basis = bone_calibs.get(canon_key, Basis.IDENTITY)
\t\t\t\t\tvar b_canon_goal := (t_weapon_skel_basis * w_basis).orthonormalized()
\t\t\t\t\tvar b_actual_goal := (b_canon_goal * r_cal).orthonormalized()
\t\t\t\t\tvar p_idx := skeleton.get_bone_parent(b_idx)
\t\t\t\t\tvar p_basis := skeleton.get_bone_global_pose(p_idx).basis.orthonormalized() if p_idx >= 0 else Basis.IDENTITY
\t\t\t\t\tgoal_q = (p_basis.inverse() * b_actual_goal).orthonormalized().get_rotation_quaternion()
\t\t\t\telif finger_local_quats.has(canon_key):
\t\t\t\t\tgoal_q = (finger_local_quats[canon_key] as Quaternion).normalized()

\t\t\t\tif curr_q.dot(goal_q) < 0.0:
\t\t\t\t\tgoal_q = -goal_q
\t\t\t\tskeleton.set_bone_pose_rotation(b_idx, curr_q.slerp(goal_q, grip_blend))


static func _extract_twist_around_axis(q: Quaternion, axis: Vector3) -> Quaternion:
\tvar a := axis.normalized()
\tvar v := Vector3(q.x, q.y, q.z)
\tvar proj := a * v.dot(a)
\tvar twist := Quaternion(proj.x, proj.y, proj.z, q.w)
\tif twist.length_squared() < 1e-8:
\t\treturn Quaternion.IDENTITY
\treturn twist.normalized()


static func _get_uniform_scale(b: Basis) -> float:
\tvar s := b.get_scale()
\treturn (absf(s.x) + absf(s.y) + absf(s.z)) / 3.0


static func _shortest_arc(from_dir: Vector3, to_dir: Vector3) -> Quaternion:
\tvar a := from_dir.normalized()
\tvar b := to_dir.normalized()
\tvar d := a.dot(b)
\tif d >= 0.99999:
\t\treturn Quaternion.IDENTITY
\tif d <= -0.99999:
\t\tvar ortho := a.cross(Vector3.UP)
\t\tif ortho.length_squared() < 0.0001:
\t\t\tortho = a.cross(Vector3.RIGHT)
\t\treturn Quaternion(ortho.normalized(), PI)
\treturn Quaternion(a, b)


static func _arr_to_vec3(v: Variant) -> Vector3:
\tif v is Vector3:
\t\treturn v as Vector3
\tif v is Array and (v as Array).size() >= 3:
\t\tvar a := v as Array
\t\treturn Vector3(float(a[0]), float(a[1]), float(a[2]))
\treturn Vector3.ZERO


static func _arr_to_quat(v: Variant) -> Quaternion:
\tif v is Quaternion:
\t\treturn (v as Quaternion).normalized()
\tif v is Array and (v as Array).size() >= 4:
\t\tvar a := v as Array
\t\treturn Quaternion(float(a[0]), float(a[1]), float(a[2]), float(a[3])).normalized()
\treturn Quaternion.IDENTITY
`;

export const PLUGIN_README = `# ForgeArm 3D — Godot 4.7 Full Auto-Rig Studio Plugin (v3.0)

Web-hosted Godot 4.7 studio plugin with a streamlined 3-step workflow that turns Mixamo FBX/GLB characters, animation packs, and ForgeArm 3D weapons into complete playable Godot scenes:

1. **Minimal Godot Dock**: Toggle **Host Web UI** on/off and **Copy URL** to open the local studio (\`http://127.0.0.1:8085\` with automatic fallback ports across Linux, Windows, macOS, WSL2, and ChromeOS Crostini).
2. **Step 1 · Mixamo FBX/GLB 1-GLB Merger**: Upload Mixamo skinned character (\`.fbx\` or \`.glb\`) + any number of Mixamo animation pack files (\`.fbx\` or \`.glb\`). Godot converts FBX natively via \`FBXDocument\` and merges everything into **1 unified \`.glb\`** with smart clip naming and scale normalization.
3. **Step 2 · Player Scene Builder & AAA Presets**: Load your merged \`player.glb\`, pick an AAA Game Preset (Tactical TPS Shooter, Competitive FPS, Action TPS Free-Run, Top-Down Twin-Stick, Heavy Mil-Sim, or Custom), configure Cameras & Player Forward/Aim rotation behavior, customize the Auto-Picked Animations (\`AnimationTree\`) and Action Input Map (\`ProjectSettings\`), and generate \`player.tscn\`.
4. **Step 3 · Add Weapon to Player Scene**: Select any \`player.tscn\` + ForgeArm weapon \`.glb\` to attach \`BoneAttachment3D\` + \`ForgeArmGripModifier\` (42-bone geometry solver) + Muzzle Flash (\`GPUParticles3D\` + \`OmniLight3D\`), Procedural Recoil, and ADS Anchor—with a runtime rig toggle (Key \`B\`).
`;

