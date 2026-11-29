export const GLB_ANIMATION_MERGER_GD = `@tool
class_name ForgeArmGlbMerger
extends RefCounted

## Merges a skinned Character .glb with any number of Mixamo or custom Animation .glb files
## into ONE self-contained binary .glb file using pure glTF 2.0 chunk composition.

const GLB_MAGIC := 0x46546C67 # "glTF"
const GLB_VERSION := 2
const GLB_CHUNK_JSON := 0x4E4F534A # "JSON"
const GLB_CHUNK_BIN := 0x004E4942 # "BIN\\0"


static func parse_glb(abs_path: String) -> Dictionary:
\tvar resolved := ProjectSettings.globalize_path(abs_path) if abs_path.begins_with("res://") else abs_path
\tif not FileAccess.file_exists(resolved):
\t\treturn {"ok": false, "error": "File does not exist: %s" % abs_path}

\tvar ext := resolved.get_extension().to_lower()
\tif ext == "fbx":
\t\tvar conv := _fbx_to_glb_bytes(abs_path, resolved)
\t\tif not conv.get("ok", false):
\t\t\treturn conv
\t\treturn _parse_glb_bytes(conv["bytes"] as PackedByteArray, abs_path.get_file())

\tif ext == "gltf":
\t\tvar txt := FileAccess.get_file_as_string(resolved)
\t\tvar parsed: Variant = JSON.parse_string(txt)
\t\tif not (parsed is Dictionary):
\t\t\treturn {"ok": false, "error": "Invalid .gltf JSON: %s" % abs_path.get_file()}
\t\tvar gltf := parsed as Dictionary
\t\tvar bin_bytes := PackedByteArray()
\t\tvar buffers: Variant = gltf.get("buffers", [])
\t\tif buffers is Array and not (buffers as Array).is_empty():
\t\t\tvar b0: Variant = (buffers as Array)[0]
\t\t\tif b0 is Dictionary:
\t\t\t\tvar uri := str((b0 as Dictionary).get("uri", ""))
\t\t\t\tif uri.begins_with("data:"):
\t\t\t\t\tvar comma := uri.find(",")
\t\t\t\t\tif comma >= 0:
\t\t\t\t\t\tbin_bytes = Marshalls.base64_to_raw(uri.substr(comma + 1))
\t\t\t\telif not uri.is_empty():
\t\t\t\t\tvar bin_path := resolved.get_base_dir().path_join(uri)
\t\t\t\t\tif FileAccess.file_exists(bin_path):
\t\t\t\t\t\tbin_bytes = FileAccess.get_file_as_bytes(bin_path)
\t\treturn {"ok": true, "gltf": gltf, "bin": bin_bytes}

\tvar bytes := FileAccess.get_file_as_bytes(resolved)
\treturn _parse_glb_bytes(bytes, abs_path.get_file())


static func _fbx_to_glb_bytes(abs_path: String, resolved_path: String) -> Dictionary:
\tvar fbx_doc := FBXDocument.new()
\tvar fbx_state := FBXState.new()
\tvar err := fbx_doc.append_from_file(resolved_path, fbx_state)
\tvar scene_buf := PackedByteArray()
\tvar has_skinned_mesh := false

\tif err == OK:
\t\tvar scene_node := fbx_doc.generate_scene(fbx_state)
\t\tif scene_node != null:
\t\t\tvar has_skel := _scene_has_skeleton(scene_node)
\t\t\tvar conv_meshes := _convert_importer_meshes_to_mesh_instances(scene_node, scene_node)
\t\t\thas_skinned_mesh = has_skel and (conv_meshes > 0 or _scene_has_mesh(scene_node))
\t\t\tvar gdoc := GLTFDocument.new()
\t\t\tvar gstate := GLTFState.new()
\t\t\tvar app_err := gdoc.append_from_scene(scene_node, gstate)
\t\t\tscene_node.queue_free()
\t\t\tif app_err == OK:
\t\t\t\tscene_buf = gdoc.generate_buffer(gstate)
\t\t\t\tif scene_buf.size() >= 20 and (not has_skinned_mesh or _glb_has_skins(scene_buf)):
\t\t\t\t\treturn {"ok": true, "bytes": scene_buf}

\t\t# Fallback: serialize FBXState directly via GLTFDocument if ImporterMesh scene lost skins
\t\tvar gdoc_direct := GLTFDocument.new()
\t\tvar buf_direct := gdoc_direct.generate_buffer(fbx_state)
\t\tif buf_direct.size() >= 20 and (not has_skinned_mesh or _glb_has_skins(buf_direct)):
\t\t\treturn {"ok": true, "bytes": buf_direct}

\tif abs_path.begins_with("res://") and ResourceLoader.exists(abs_path):
\t\tvar packed := ResourceLoader.load(abs_path, "", ResourceLoader.CACHE_MODE_REPLACE) as PackedScene
\t\tif packed != null:
\t\t\tvar inst := packed.instantiate()
\t\t\tif inst != null:
\t\t\t\t_convert_importer_meshes_to_mesh_instances(inst, inst)
\t\t\t\tvar gdoc2 := GLTFDocument.new()
\t\t\t\tvar gstate2 := GLTFState.new()
\t\t\t\tvar app_err2 := gdoc2.append_from_scene(inst, gstate2)
\t\t\t\tinst.queue_free()
\t\t\t\tif app_err2 == OK:
\t\t\t\t\tvar buf2 := gdoc2.generate_buffer(gstate2)
\t\t\t\t\tif buf2.size() >= 20 and (not has_skinned_mesh or _glb_has_skins(buf2)):
\t\t\t\t\t\treturn {"ok": true, "bytes": buf2}

\tif scene_buf.size() >= 20:
\t\treturn {"ok": true, "bytes": scene_buf}

\treturn {"ok": false, "error": "Could not convert FBX to GLB: %s (err %d)" % [abs_path.get_file(), err]}


static func _scene_has_skeleton(root: Node) -> bool:
\tvar stack: Array[Node] = [root]
\twhile not stack.is_empty():
\t\tvar n := stack.pop_back()
\t\tif n is Skeleton3D:
\t\t\treturn true
\t\tfor ch in n.get_children():
\t\t\tstack.append(ch)
\treturn false


static func _find_first_skeleton(root: Node) -> Skeleton3D:
\tvar stack: Array[Node] = [root]
\twhile not stack.is_empty():
\t\tvar n := stack.pop_back()
\t\tif n is Skeleton3D:
\t\t\treturn n as Skeleton3D
\t\tfor ch in n.get_children():
\t\t\tstack.append(ch)
\treturn null


static func _scene_has_mesh(root: Node) -> bool:
\tvar stack: Array[Node] = [root]
\twhile not stack.is_empty():
\t\tvar n := stack.pop_back()
\t\tif n is MeshInstance3D or n.get_class() == "ImporterMeshInstance3D":
\t\t\treturn true
\t\tfor ch in n.get_children():
\t\t\tstack.append(ch)
\treturn false


static func _convert_importer_meshes_to_mesh_instances(node: Node, root: Node) -> int:
\tvar converted := 0
\tvar children := node.get_children()
\tfor ch in children:
\t\tconverted += _convert_importer_meshes_to_mesh_instances(ch, root)

\tif node.get_class() == "ImporterMeshInstance3D" and node.get_parent() != null:
\t\tvar parent := node.get_parent()
\t\tvar idx := node.get_index()
\t\tvar mi := MeshInstance3D.new()
\t\tmi.name = node.name
\t\tif node is Node3D:
\t\t\tmi.transform = (node as Node3D).transform
\t\t\tmi.visible = (node as Node3D).visible
\t\tvar imp_mesh: Variant = node.get("mesh")
\t\tif imp_mesh != null and imp_mesh is Mesh:
\t\t\tmi.mesh = imp_mesh as Mesh
\t\telif imp_mesh != null and (imp_mesh as Object).has_method("get_mesh"):
\t\t\tvar arr_mesh: Variant = (imp_mesh as Object).call("get_mesh")
\t\t\tif arr_mesh is Mesh:
\t\t\t\tmi.mesh = arr_mesh as Mesh
\t\tvar imp_skin: Variant = node.get("skin")
\t\tif imp_skin is Skin:
\t\t\tmi.skin = imp_skin as Skin
\t\tvar skel_np: Variant = node.get("skeleton_path")
\t\tvar cs: Variant = node.get("cast_shadow")
\t\tif cs is int:
\t\t\tmi.set("cast_shadow", cs)

\t\tvar sub_children := node.get_children()
\t\tfor sc in sub_children:
\t\t\tnode.remove_child(sc)
\t\t\tmi.add_child(sc)

\t\tparent.remove_child(node)
\t\tparent.add_child(mi)
\t\tparent.move_child(mi, idx)
\t\tmi.owner = root
\t\tfor sc in sub_children:
\t\t\tif sc.owner == null or sc.owner == node:
\t\t\t\tsc.owner = root

\t\tif skel_np is NodePath and not (skel_np as NodePath).is_empty():
\t\t\tmi.skeleton = skel_np as NodePath
\t\telif parent is Skeleton3D:
\t\t\tmi.skeleton = NodePath("..")
\t\telif mi.skin != null:
\t\t\tvar first_skel := _find_first_skeleton(root)
\t\t\tif first_skel != null:
\t\t\t\tmi.skeleton = mi.get_path_to(first_skel)

\t\tnode.queue_free()
\t\tconverted += 1

\treturn converted


static func _glb_has_skins(bytes: PackedByteArray) -> bool:
\tvar parsed := _parse_glb_bytes(bytes, "converted.glb")
\tif not parsed.get("ok", false):
\t\treturn false
\tvar gltf := parsed.get("gltf", {}) as Dictionary
\tvar skins: Variant = gltf.get("skins", [])
\treturn skins is Array and not (skins as Array).is_empty()


static func _parse_glb_bytes(bytes: PackedByteArray, file_label: String) -> Dictionary:
\tif bytes.size() < 20:
\t\treturn {"ok": false, "error": "GLB file too small: %s" % file_label}
\tif bytes.decode_u32(0) != GLB_MAGIC:
\t\treturn {"ok": false, "error": "Not a binary GLB file: %s" % file_label}

\tvar json_dict: Dictionary = {}
\tvar bin_chunk := PackedByteArray()
\tvar offset: int = 12
\twhile offset + 8 <= bytes.size():
\t\tvar chunk_len: int = bytes.decode_u32(offset)
\t\tvar chunk_type: int = bytes.decode_u32(offset + 4)
\t\tvar chunk_start: int = offset + 8
\t\tvar chunk_end: int = mini(chunk_start + chunk_len, bytes.size())
\t\tif chunk_type == GLB_CHUNK_JSON:
\t\t\tvar txt := bytes.slice(chunk_start, chunk_end).get_string_from_utf8()
\t\t\tvar parsed: Variant = JSON.parse_string(txt)
\t\t\tif parsed is Dictionary:
\t\t\t\tjson_dict = parsed as Dictionary
\t\telif chunk_type == GLB_CHUNK_BIN:
\t\t\tbin_chunk = bytes.slice(chunk_start, chunk_end)
\t\tvar padded := (chunk_len + 3) & ~3
\t\toffset = chunk_start + padded

\tif json_dict.is_empty():
\t\treturn {"ok": false, "error": "No valid JSON chunk in %s" % file_label}
\treturn {"ok": true, "gltf": json_dict, "bin": bin_chunk}


static func inspect_glb_summary(path: String) -> Dictionary:
\tvar parsed := parse_glb(path)
\tif not parsed.get("ok", false):
\t\treturn parsed
\tvar gltf: Dictionary = parsed["gltf"]
\tvar anims_raw: Variant = gltf.get("animations", [])
\tvar anim_names: Array[String] = []
\tif anims_raw is Array:
\t\tfor idx in (anims_raw as Array).size():
\t\t\tvar a_v: Variant = (anims_raw as Array)[idx]
\t\t\tif a_v is Dictionary:
\t\t\t\tvar raw_name := str((a_v as Dictionary).get("name", ""))
\t\t\t\tanim_names.append(_resolve_clean_anim_name(raw_name, path, idx, (anims_raw as Array).size()))
\tvar nodes_count := (gltf.get("nodes", []) as Array).size() if gltf.get("nodes", []) is Array else 0
\tvar meshes_count := (gltf.get("meshes", []) as Array).size() if gltf.get("meshes", []) is Array else 0
\tvar skins_count := (gltf.get("skins", []) as Array).size() if gltf.get("skins", []) is Array else 0
\treturn {
\t\t"ok": true,
\t\t"path": path,
\t\t"nodes": nodes_count,
\t\t"meshes": meshes_count,
\t\t"skins": skins_count,
\t\t"animations": anim_names,
\t}


static func merge_character_and_animations(
\tbase_char_path: String,
\tanim_paths: Array,
\toutput_res_path: String,
\tpreserve_base_anims: bool = true,
\tforce_in_place: bool = true
) -> Dictionary:
\tvar base_parsed := parse_glb(base_char_path)
\tif not base_parsed.get("ok", false):
\t\treturn base_parsed

\tvar base_gltf: Dictionary = (base_parsed["gltf"] as Dictionary).duplicate(true)
\tvar base_bin: PackedByteArray = (base_parsed["bin"] as PackedByteArray).duplicate()
\t_pad_bytes(base_bin, 4, 0)

\tif not base_gltf.has("bufferViews") or not (base_gltf["bufferViews"] is Array):
\t\tbase_gltf["bufferViews"] = []
\tif not base_gltf.has("accessors") or not (base_gltf["accessors"] is Array):
\t\tbase_gltf["accessors"] = []
\tif not base_gltf.has("buffers") or not (base_gltf["buffers"] is Array) or (base_gltf["buffers"] as Array).is_empty():
\t\tbase_gltf["buffers"] = [{"byteLength": base_bin.size()}]
\telse:
\t\tvar b0 := (base_gltf["buffers"] as Array)[0] as Dictionary
\t\tb0.erase("uri")

\tvar base_nodes: Array = base_gltf.get("nodes", [])
\tvar exact_map: Dictionary = {}
\tvar norm_map: Dictionary = {}
\tvar root_hips_nodes: Dictionary = {}
\tfor i in base_nodes.size():
\t\tvar nd_v: Variant = base_nodes[i]
\t\tif nd_v is Dictionary:
\t\t\tvar n_name := str((nd_v as Dictionary).get("name", ""))
\t\t\tif not n_name.is_empty():
\t\t\t\texact_map[n_name] = i
\t\t\t\tvar nk := _normalize_bone_key(n_name)
\t\t\t\tif not nk.is_empty() and not norm_map.has(nk):
\t\t\t\t\tnorm_map[nk] = i
\t\t\t\tif _is_root_or_hips_bone_key(nk):
\t\t\t\t\troot_hips_nodes[i] = true

\t# Also mark skeleton skin root joint(s) so non-Mixamo skeletons work too
\tvar base_skins: Variant = base_gltf.get("skins", [])
\tif base_skins is Array:
\t\tfor sk_v in (base_skins as Array):
\t\t\tif sk_v is Dictionary:
\t\t\t\tvar joints: Variant = (sk_v as Dictionary).get("joints", [])
\t\t\t\tif joints is Array and not (joints as Array).is_empty():
\t\t\t\t\troot_hips_nodes[int((joints as Array)[0])] = true

\tvar base_hips_scale := _estimate_skeleton_scale(base_gltf)
\tvar in_place_threshold := maxf(0.06 * base_hips_scale, 0.04)
\tvar root_up_cache: Dictionary = {}
\tvar root_rest_cache: Dictionary = {}
\tfor rn_v in root_hips_nodes.keys():
\t\tvar rn := int(rn_v)
\t\troot_up_cache[rn] = _compute_gltf_node_up_axis(base_gltf, rn)
\t\troot_rest_cache[rn] = _get_gltf_node_translation(base_gltf, rn)

\tvar merged_anims: Array = []
\tvar used_names: Dictionary = {}
\tvar in_place_stripped_count := 0

\tif preserve_base_anims and base_gltf.has("animations") and base_gltf["animations"] is Array:
\t\tvar existing: Array = base_gltf["animations"]
\t\tfor idx in existing.size():
\t\t\tvar a_d := (existing[idx] as Dictionary).duplicate(true)
\t\t\tvar c_name := _unique_name(
\t\t\t\t_resolve_clean_anim_name(str(a_d.get("name", "")), base_char_path, idx, existing.size()),
\t\t\t\tused_names
\t\t\t)
\t\t\ta_d["name"] = c_name
\t\t\tif force_in_place and not _is_death_clip_name(c_name):
\t\t\t\tif _strip_existing_gltf_anim_in_place(a_d, base_gltf, base_bin, root_hips_nodes, root_up_cache, root_rest_cache, in_place_threshold):
\t\t\t\t\tin_place_stripped_count += 1
\t\t\tmerged_anims.append(a_d)

\tvar merged_clip_names: Array[String] = []
\tfor a_d in merged_anims:
\t\tmerged_clip_names.append(str((a_d as Dictionary).get("name", "")))

\tvar warnings: Array[String] = []
\tfor anim_path_v in anim_paths:
\t\tvar anim_path := str(anim_path_v).strip_edges()
\t\tif anim_path.is_empty():
\t\t\tcontinue
\t\tvar anim_parsed := parse_glb(anim_path)
\t\tif not anim_parsed.get("ok", false):
\t\t\twarnings.append("Skipped %s: %s" % [anim_path.get_file(), str(anim_parsed.get("error", ""))])
\t\t\tcontinue

\t\tvar anim_gltf: Dictionary = anim_parsed["gltf"]
\t\tvar anim_bin: PackedByteArray = anim_parsed["bin"]
\t\tvar anim_nodes: Array = anim_gltf.get("nodes", [])
\t\tvar src_anims: Variant = anim_gltf.get("animations", [])
\t\tif not (src_anims is Array) or (src_anims as Array).is_empty():
\t\t\twarnings.append("No animations inside %s" % anim_path.get_file())
\t\t\tcontinue

\t\t# Build node remap table (anim node idx -> base node idx)
\t\tvar node_remap: Dictionary = {}
\t\tfor si in anim_nodes.size():
\t\t\tvar snd_v: Variant = anim_nodes[si]
\t\t\tif snd_v is Dictionary:
\t\t\t\tvar s_name := str((snd_v as Dictionary).get("name", ""))
\t\t\t\tif exact_map.has(s_name):
\t\t\t\t\tnode_remap[si] = exact_map[s_name]
\t\t\t\telse:
\t\t\t\t\tvar nk := _normalize_bone_key(s_name)
\t\t\t\t\tif norm_map.has(nk):
\t\t\t\t\t\tnode_remap[si] = norm_map[nk]

\t\tvar anim_hips_scale := _estimate_skeleton_scale(anim_gltf)
\t\tvar trans_scale := 1.0
\t\tif anim_hips_scale > 0.0001 and base_hips_scale > 0.0001:
\t\t\tvar ratio := base_hips_scale / anim_hips_scale
\t\t\tif ratio < 0.2 or ratio > 5.0:
\t\t\t\ttrans_scale = ratio

\t\tvar src_arr := src_anims as Array
\t\tfor a_idx in src_arr.size():
\t\t\tvar src_anim_v: Variant = src_arr[a_idx]
\t\t\tif not (src_anim_v is Dictionary):
\t\t\t\tcontinue
\t\t\tvar src_anim := src_anim_v as Dictionary
\t\t\tvar src_samplers: Array = src_anim.get("samplers", [])
\t\t\tvar src_channels: Array = src_anim.get("channels", [])

\t\t\tvar sampler_needs_trans_scale: Dictionary = {}
\t\t\tvar sampler_root_lock: Dictionary = {}
\t\t\tvar new_channels: Array = []
\t\t\tvar used_samplers: Dictionary = {}
\t\t\tfor ch_v in src_channels:
\t\t\t\tif not (ch_v is Dictionary):
\t\t\t\t\tcontinue
\t\t\t\tvar ch := ch_v as Dictionary
\t\t\t\tvar target: Dictionary = ch.get("target", {})
\t\t\t\tif not target.has("node"):
\t\t\t\t\tcontinue
\t\t\t\tvar src_node := int(target["node"])
\t\t\t\tif not node_remap.has(src_node):
\t\t\t\t\tcontinue
\t\t\t\tvar dst_node := int(node_remap[src_node])
\t\t\t\tvar s_idx := int(ch.get("sampler", 0))
\t\t\t\tvar t_path := str(target.get("path", "rotation"))
\t\t\t\tif t_path == "translation":
\t\t\t\t\tif absf(trans_scale - 1.0) > 0.01:
\t\t\t\t\t\tsampler_needs_trans_scale[s_idx] = trans_scale
\t\t\t\t\tif root_hips_nodes.has(dst_node):
\t\t\t\t\t\tsampler_root_lock[s_idx] = dst_node
\t\t\t\tused_samplers[s_idx] = true
\t\t\t\tnew_channels.append({
\t\t\t\t\t"sampler": s_idx,
\t\t\t\t\t"target": {
\t\t\t\t\t\t"node": dst_node,
\t\t\t\t\t\t"path": t_path,
\t\t\t\t\t}
\t\t\t\t})

\t\t\tif new_channels.is_empty():
\t\t\t\twarnings.append("No matching bones found for %s" % anim_path.get_file())
\t\t\t\tcontinue

\t\t\tvar clean_name := _unique_name(
\t\t\t\t_resolve_clean_anim_name(str(src_anim.get("name", "")), anim_path, a_idx, src_arr.size(), true),
\t\t\t\tused_names
\t\t\t)
\t\t\tvar allow_in_place := force_in_place and not _is_death_clip_name(clean_name)
\t\t\tvar clip_stripped := false

\t\t\tvar sampler_remap: Dictionary = {}
\t\t\tvar new_samplers: Array = []
\t\t\tfor s_idx_v in used_samplers.keys():
\t\t\t\tvar s_idx := int(s_idx_v)
\t\t\t\tif s_idx < 0 or s_idx >= src_samplers.size():
\t\t\t\t\tcontinue
\t\t\t\tvar src_samp := src_samplers[s_idx] as Dictionary
\t\t\t\tvar new_in := _copy_accessor(
\t\t\t\t\tint(src_samp.get("input", 0)),
\t\t\t\t\tanim_gltf,
\t\t\t\t\tanim_bin,
\t\t\t\t\tbase_gltf,
\t\t\t\t\tbase_bin,
\t\t\t\t\t1.0
\t\t\t\t)
\t\t\t\tvar out_scale := float(sampler_needs_trans_scale.get(s_idx, 1.0))
\t\t\t\tvar lock_dst := int(sampler_root_lock.get(s_idx, -1)) if allow_in_place else -1
\t\t\t\tvar lock_opts := {}
\t\t\t\tif lock_dst >= 0:
\t\t\t\t\tvar r_info: Dictionary = root_rest_cache.get(lock_dst, {})
\t\t\t\t\tlock_opts = {
\t\t\t\t\t\t"lock": true,
\t\t\t\t\t\t"up_dir": root_up_cache.get(lock_dst, Vector3.UP),
\t\t\t\t\t\t"rest_pos": r_info.get("pos", Vector3.ZERO),
\t\t\t\t\t\t"has_rest": r_info.get("has", false),
\t\t\t\t\t\t"threshold": in_place_threshold,
\t\t\t\t\t}
\t\t\t\tvar new_out := _copy_accessor(
\t\t\t\t\tint(src_samp.get("output", 0)),
\t\t\t\t\tanim_gltf,
\t\t\t\t\tanim_bin,
\t\t\t\t\tbase_gltf,
\t\t\t\t\tbase_bin,
\t\t\t\t\tout_scale,
\t\t\t\t\tlock_opts
\t\t\t\t)
\t\t\t\tif bool(lock_opts.get("stripped", false)):
\t\t\t\t\tclip_stripped = true
\t\t\t\tif new_in < 0 or new_out < 0:
\t\t\t\t\tcontinue
\t\t\t\tsampler_remap[s_idx] = new_samplers.size()
\t\t\t\tnew_samplers.append({
\t\t\t\t\t"input": new_in,
\t\t\t\t\t"interpolation": str(src_samp.get("interpolation", "LINEAR")),
\t\t\t\t\t"output": new_out,
\t\t\t\t})

\t\t\tif clip_stripped:
\t\t\t\tin_place_stripped_count += 1

\t\t\tvar final_channels: Array = []
\t\t\tfor ch_v in new_channels:
\t\t\t\tvar ch_d := ch_v as Dictionary
\t\t\t\tvar old_s := int(ch_d["sampler"])
\t\t\t\tif sampler_remap.has(old_s):
\t\t\t\t\tch_d["sampler"] = sampler_remap[old_s]
\t\t\t\t\tfinal_channels.append(ch_d)

\t\t\tif final_channels.is_empty():
\t\t\t\tcontinue

\t\t\tmerged_anims.append({
\t\t\t\t"name": clean_name,
\t\t\t\t"channels": final_channels,
\t\t\t\t"samplers": new_samplers,
\t\t\t})
\t\t\tmerged_clip_names.append(clean_name)

\tbase_gltf["animations"] = merged_anims
\t_pad_bytes(base_bin, 4, 0)
\t((base_gltf["buffers"] as Array)[0] as Dictionary)["byteLength"] = base_bin.size()

\tvar abs_out := ProjectSettings.globalize_path(output_res_path) if output_res_path.begins_with("res://") else output_res_path
\tDirAccess.make_dir_recursive_absolute(abs_out.get_base_dir())
\tvar write_err := _write_glb_binary(abs_out, base_gltf, base_bin)
\tif write_err != OK:
\t\treturn {"ok": false, "error": "Failed writing merged GLB (err %d)" % write_err}

\tvar out_skins := (base_gltf.get("skins", []) as Array).size() if base_gltf.get("skins", []) is Array else 0
\tvar out_meshes := (base_gltf.get("meshes", []) as Array).size() if base_gltf.get("meshes", []) is Array else 0

\treturn {
\t\t"ok": true,
\t\t"output_path": output_res_path,
\t\t"animations": merged_clip_names,
\t\t"animation_count": merged_clip_names.size(),
\t\t"in_place_stripped": in_place_stripped_count,
\t\t"skins": out_skins,
\t\t"meshes": out_meshes,
\t\t"warnings": warnings,
\t}


static func _copy_accessor(
\tsrc_acc_idx: int,
\tsrc_gltf: Dictionary,
\tsrc_bin: PackedByteArray,
\tdst_gltf: Dictionary,
\tdst_bin: PackedByteArray,
\tvec3_scale: float,
\tlock_opts: Dictionary = {}
) -> int:
\tvar src_accs: Array = src_gltf.get("accessors", [])
\tvar src_bvs: Array = src_gltf.get("bufferViews", [])
\tif src_acc_idx < 0 or src_acc_idx >= src_accs.size():
\t\treturn -1
\tvar acc: Dictionary = (src_accs[src_acc_idx] as Dictionary).duplicate(true)
\tif not acc.has("bufferView"):
\t\treturn -1
\tvar bv_idx := int(acc["bufferView"])
\tif bv_idx < 0 or bv_idx >= src_bvs.size():
\t\treturn -1
\tvar bv: Dictionary = src_bvs[bv_idx] as Dictionary

\tvar count := int(acc.get("count", 0))
\tvar comp_type := int(acc.get("componentType", 5126))
\tvar acc_type := str(acc.get("type", "SCALAR"))
\tvar elem_size := _comp_byte_size(comp_type) * _type_comp_count(acc_type)
\tvar bv_offset := int(bv.get("byteOffset", 0))
\tvar acc_offset := int(acc.get("byteOffset", 0))
\tvar stride := int(bv.get("byteStride", elem_size))
\tif stride < elem_size:
\t\tstride = elem_size

\tvar extracted := PackedByteArray()
\textracted.resize(count * elem_size)
\tvar base_start := bv_offset + acc_offset
\tfor k in count:
\t\tvar s_pos := base_start + k * stride
\t\tif s_pos + elem_size > src_bin.size():
\t\t\tbreak
\t\tfor b in elem_size:
\t\t\textracted[k * elem_size + b] = src_bin[s_pos + b]

\tif absf(vec3_scale - 1.0) > 0.01 and comp_type == 5126 and acc_type == "VEC3":
\t\tfor k in count:
\t\t\tvar f_off := k * 12
\t\t\textracted.encode_float(f_off, extracted.decode_float(f_off) * vec3_scale)
\t\t\textracted.encode_float(f_off + 4, extracted.decode_float(f_off + 4) * vec3_scale)
\t\t\textracted.encode_float(f_off + 8, extracted.decode_float(f_off + 8) * vec3_scale)
\t\tif acc.has("min") and acc["min"] is Array and (acc["min"] as Array).size() >= 3:
\t\t\tvar mn := acc["min"] as Array
\t\t\tacc["min"] = [float(mn[0]) * vec3_scale, float(mn[1]) * vec3_scale, float(mn[2]) * vec3_scale]
\t\tif acc.has("max") and acc["max"] is Array and (acc["max"] as Array).size() >= 3:
\t\t\tvar mx := acc["max"] as Array
\t\t\tacc["max"] = [float(mx[0]) * vec3_scale, float(mx[1]) * vec3_scale, float(mx[2]) * vec3_scale]

\tif bool(lock_opts.get("lock", false)) and comp_type == 5126 and acc_type == "VEC3" and count > 1:
\t\tvar up_dir: Vector3 = (lock_opts.get("up_dir", Vector3.UP) as Vector3).normalized()
\t\tvar has_rest := bool(lock_opts.get("has_rest", false))
\t\tvar ref_pos: Vector3 = lock_opts.get("rest_pos", Vector3.ZERO) as Vector3
\t\tif not has_rest:
\t\t\tref_pos = Vector3(extracted.decode_float(0), extracted.decode_float(4), extracted.decode_float(8))
\t\tvar thresh := float(lock_opts.get("threshold", 0.05))
\t\tvar max_h := 0.0
\t\tfor k in count:
\t\t\tvar f_off := k * 12
\t\t\tvar p := Vector3(extracted.decode_float(f_off), extracted.decode_float(f_off + 4), extracted.decode_float(f_off + 8))
\t\t\tvar delta := p - ref_pos
\t\t\tvar horiz := delta - up_dir * delta.dot(up_dir)
\t\t\tmax_h = maxf(max_h, horiz.length())
\t\tif max_h > thresh:
\t\t\tvar mn_v := Vector3(INF, INF, INF)
\t\t\tvar mx_v := Vector3(-INF, -INF, -INF)
\t\t\tfor k in count:
\t\t\t\tvar f_off := k * 12
\t\t\t\tvar p := Vector3(extracted.decode_float(f_off), extracted.decode_float(f_off + 4), extracted.decode_float(f_off + 8))
\t\t\t\tvar fixed := ref_pos + up_dir * (p - ref_pos).dot(up_dir)
\t\t\t\textracted.encode_float(f_off, fixed.x)
\t\t\t\textracted.encode_float(f_off + 4, fixed.y)
\t\t\t\textracted.encode_float(f_off + 8, fixed.z)
\t\t\t\tmn_v = mn_v.min(fixed)
\t\t\t\tmx_v = mx_v.max(fixed)
\t\t\tacc["min"] = [mn_v.x, mn_v.y, mn_v.z]
\t\t\tacc["max"] = [mx_v.x, mx_v.y, mx_v.z]
\t\t\tlock_opts["stripped"] = true

\t_pad_bytes(dst_bin, 4, 0)
\tvar new_bv_offset := dst_bin.size()
\tdst_bin.append_array(extracted)
\t_pad_bytes(dst_bin, 4, 0)

\tvar dst_bvs := dst_gltf["bufferViews"] as Array
\tvar new_bv_idx := dst_bvs.size()
\tdst_bvs.append({
\t\t"buffer": 0,
\t\t"byteOffset": new_bv_offset,
\t\t"byteLength": extracted.size(),
\t})

\tacc["bufferView"] = new_bv_idx
\tacc.erase("byteOffset")
\tvar dst_accs := dst_gltf["accessors"] as Array
\tvar new_acc_idx := dst_accs.size()
\tdst_accs.append(acc)
\treturn new_acc_idx


static func _write_glb_binary(abs_out: String, gltf: Dictionary, bin_data: PackedByteArray) -> Error:
\tvar json_bytes := JSON.stringify(gltf).to_utf8_buffer()
\t_pad_bytes(json_bytes, 4, 0x20)
\tvar padded_bin := bin_data.duplicate()
\t_pad_bytes(padded_bin, 4, 0)

\tvar total_len := 12 + 8 + json_bytes.size() + 8 + padded_bin.size()
\tvar f := FileAccess.open(abs_out, FileAccess.WRITE)
\tif f == null:
\t\treturn FileAccess.get_open_error()
\tf.store_32(GLB_MAGIC)
\tf.store_32(GLB_VERSION)
\tf.store_32(total_len)
\tf.store_32(json_bytes.size())
\tf.store_32(GLB_CHUNK_JSON)
\tf.store_buffer(json_bytes)
\tf.store_32(padded_bin.size())
\tf.store_32(GLB_CHUNK_BIN)
\tf.store_buffer(padded_bin)
\tf.close()
\treturn OK


static func _pad_bytes(arr: PackedByteArray, align: int, fill_byte: int) -> void:
\tvar rem := arr.size() % align
\tif rem == 0:
\t\treturn
\tvar pad := align - rem
\tfor _i in pad:
\t\tarr.append(fill_byte)


static func _comp_byte_size(ct: int) -> int:
\tmatch ct:
\t\t5120, 5121:
\t\t\treturn 1
\t\t5122, 5123:
\t\t\treturn 2
\t\t5125, 5126:
\t\t\treturn 4
\treturn 4


static func _type_comp_count(t: String) -> int:
\tmatch t:
\t\t"SCALAR":
\t\t\treturn 1
\t\t"VEC2":
\t\t\treturn 2
\t\t"VEC3":
\t\t\treturn 3
\t\t"VEC4", "MAT2":
\t\t\treturn 4
\t\t"MAT3":
\t\t\treturn 9
\t\t"MAT4":
\t\t\treturn 16
\treturn 1


static func _normalize_bone_key(raw: String) -> String:
\tvar s := raw.to_lower().strip_edges()
\tvar colon := s.rfind(":")
\tif colon >= 0:
\t\ts = s.substr(colon + 1)
\tif s.begins_with("mixamorig"):
\t\tvar us := s.find("_")
\t\tif us >= 0:
\t\t\ts = s.substr(us + 1)
\t\telse:
\t\t\ts = s.substr(9)
\ts = s.replace("_", "").replace("-", "").replace(" ", "").replace(".", "")
\treturn s


static func _is_generic_anim_token(tok: String) -> bool:
\tvar t := tok.strip_edges().to_lower().replace("-", "_").replace(" ", "_")
\tif t.is_empty():
\t\treturn true
\tif t.contains("mixamo") or t == "animation" or t == "default" or t == "action" or t == "armature" or t == "armatureaction" or t == "skeleton" or t == "root" or t == "scene" or t == "unreal_take" or t == "cinema_4d_main" or t == "clip" or t == "anim":
\t\treturn true
\tif t.begins_with("take") and (t.length() == 4 or t.substr(4, 1) == "_" or t.substr(4, 1).is_valid_int()):
\t\treturn true
\tif t.begins_with("layer") or t.begins_with("baselayer") or t.begins_with("base_layer") or t.begins_with("animlayer"):
\t\treturn true
\tif t.begins_with("anim_") and t.substr(5).is_valid_int():
\t\treturn true
\treturn false


static func _resolve_clean_anim_name(raw_name: String, file_path: String, idx: int, total: int, prefer_filename: bool = false) -> String:
\tvar stem := file_path.get_file().get_basename().strip_edges().replace(" ", "_")
\tif prefer_filename and total == 1 and not stem.is_empty():
\t\treturn stem

\tvar trimmed := raw_name.strip_edges()
\tvar normalized_sep := trimmed.replace("::", "|").replace("/", "|")
\tvar parts := normalized_sep.split("|", false)
\tvar chosen := ""
\tfor pi in range(parts.size() - 1, -1, -1):
\t\tvar seg := str(parts[pi]).strip_edges()
\t\tif not _is_generic_anim_token(seg):
\t\t\tchosen = seg.replace(" ", "_")
\t\t\tbreak

\tif not chosen.is_empty():
\t\treturn chosen

\tif total > 1 and not stem.is_empty():
\t\treturn "%s_%d" % [stem, idx + 1]
\treturn stem if not stem.is_empty() else "anim_%d" % [idx + 1]


static func _unique_name(base_name: String, used: Dictionary) -> String:
\tvar clean := base_name if not base_name.is_empty() else "anim"
\tif not used.has(clean):
\t\tused[clean] = true
\t\treturn clean
\tvar k := 2
\twhile used.has("%s_%d" % [clean, k]):
\t\tk += 1
\tvar out := "%s_%d" % [clean, k]
\tused[out] = true
\treturn out


static func _estimate_skeleton_scale(gltf: Dictionary) -> float:
\tvar nodes: Array = gltf.get("nodes", [])
\tfor n_v in nodes:
\t\tif n_v is Dictionary:
\t\t\tvar n := n_v as Dictionary
\t\t\tif _normalize_bone_key(str(n.get("name", ""))) == "hips":
\t\t\t\tvar t: Variant = n.get("translation", null)
\t\t\t\tif t is Array and (t as Array).size() >= 3:
\t\t\t\t\treturn Vector3(float((t as Array)[0]), float((t as Array)[1]), float((t as Array)[2])).length()
\treturn 1.0


static func _is_root_or_hips_bone_key(nk: String) -> bool:
\treturn nk == "hips" or nk == "pelvis" or nk == "root" or nk == "bip01" or nk == "bip01pelvis" or nk == "armature"


static func _is_death_clip_name(clip_name: String) -> bool:
\tvar low := clip_name.to_lower()
\treturn low.contains("death") or low.contains("dying")


static func _compute_gltf_node_up_axis(gltf: Dictionary, target_node_idx: int) -> Vector3:
\tvar nodes: Array = gltf.get("nodes", [])
\tvar parent_of: Dictionary = {}
\tfor pi in nodes.size():
\t\tvar nd_v: Variant = nodes[pi]
\t\tif nd_v is Dictionary:
\t\t\tvar ch_v: Variant = (nd_v as Dictionary).get("children", [])
\t\t\tif ch_v is Array:
\t\t\t\tfor c_v in (ch_v as Array):
\t\t\t\t\tparent_of[int(c_v)] = pi
\tvar chain: Array[int] = []
\tvar cur := int(parent_of.get(target_node_idx, -1))
\twhile cur >= 0 and chain.size() < 32:
\t\tchain.push_front(cur)
\t\tcur = int(parent_of.get(cur, -1))
\tvar acc := Basis.IDENTITY
\tfor ni in chain:
\t\tif ni >= 0 and ni < nodes.size() and nodes[ni] is Dictionary:
\t\t\tvar r: Variant = (nodes[ni] as Dictionary).get("rotation", null)
\t\t\tif r is Array and (r as Array).size() >= 4:
\t\t\t\tvar q := Quaternion(float((r as Array)[0]), float((r as Array)[1]), float((r as Array)[2]), float((r as Array)[3])).normalized()
\t\t\t\tacc = acc * Basis(q)
\tvar up := (acc.inverse() * Vector3.UP).normalized()
\treturn up if up.length_squared() > 0.1 else Vector3.UP


static func _get_gltf_node_translation(gltf: Dictionary, node_idx: int) -> Dictionary:
\tvar nodes: Array = gltf.get("nodes", [])
\tif node_idx >= 0 and node_idx < nodes.size() and nodes[node_idx] is Dictionary:
\t\tvar t: Variant = (nodes[node_idx] as Dictionary).get("translation", null)
\t\tif t is Array and (t as Array).size() >= 3:
\t\t\treturn {"has": true, "pos": Vector3(float((t as Array)[0]), float((t as Array)[1]), float((t as Array)[2]))}
\treturn {"has": false, "pos": Vector3.ZERO}


static func _strip_existing_gltf_anim_in_place(
\tanim_dict: Dictionary,
\tgltf: Dictionary,
\tbin_data: PackedByteArray,
\troot_hips_nodes: Dictionary,
\tup_cache: Dictionary,
\trest_cache: Dictionary,
\tthreshold: float
) -> bool:
\tvar samplers: Variant = anim_dict.get("samplers", [])
\tvar channels: Variant = anim_dict.get("channels", [])
\tif not (samplers is Array) or not (channels is Array):
\t\treturn false
\tvar accs: Array = gltf.get("accessors", [])
\tvar bvs: Array = gltf.get("bufferViews", [])
\tvar stripped := false
\tfor ch_v in (channels as Array):
\t\tif not (ch_v is Dictionary):
\t\t\tcontinue
\t\tvar ch := ch_v as Dictionary
\t\tvar tgt: Dictionary = ch.get("target", {})
\t\tif not tgt.has("node") or str(tgt.get("path", "")) != "translation":
\t\t\tcontinue
\t\tvar n_idx := int(tgt["node"])
\t\tif not root_hips_nodes.has(n_idx):
\t\t\tcontinue
\t\tvar s_idx := int(ch.get("sampler", -1))
\t\tif s_idx < 0 or s_idx >= (samplers as Array).size():
\t\t\tcontinue
\t\tvar out_idx := int(((samplers as Array)[s_idx] as Dictionary).get("output", -1))
\t\tif out_idx < 0 or out_idx >= accs.size():
\t\t\tcontinue
\t\tvar acc := accs[out_idx] as Dictionary
\t\tif int(acc.get("componentType", 0)) != 5126 or str(acc.get("type", "")) != "VEC3":
\t\t\tcontinue
\t\tvar bv_idx := int(acc.get("bufferView", -1))
\t\tif bv_idx < 0 or bv_idx >= bvs.size():
\t\t\tcontinue
\t\tvar bv := bvs[bv_idx] as Dictionary
\t\tvar count := int(acc.get("count", 0))
\t\tif count <= 1:
\t\t\tcontinue
\t\tvar stride := maxi(12, int(bv.get("byteStride", 12)))
\t\tvar base_off := int(bv.get("byteOffset", 0)) + int(acc.get("byteOffset", 0))
\t\tif base_off + (count - 1) * stride + 12 > bin_data.size():
\t\t\tcontinue
\t\tvar up_dir: Vector3 = (up_cache.get(n_idx, Vector3.UP) as Vector3).normalized()
\t\tvar r_info: Dictionary = rest_cache.get(n_idx, {})
\t\tvar ref_pos: Vector3 = r_info.get("pos", Vector3.ZERO) as Vector3
\t\tif not bool(r_info.get("has", false)):
\t\t\tref_pos = Vector3(bin_data.decode_float(base_off), bin_data.decode_float(base_off + 4), bin_data.decode_float(base_off + 8))
\t\tvar max_h := 0.0
\t\tfor k in count:
\t\t\tvar off := base_off + k * stride
\t\t\tvar p := Vector3(bin_data.decode_float(off), bin_data.decode_float(off + 4), bin_data.decode_float(off + 8))
\t\t\tvar delta := p - ref_pos
\t\t\tvar horiz := delta - up_dir * delta.dot(up_dir)
\t\t\tmax_h = maxf(max_h, horiz.length())
\t\tif max_h > threshold:
\t\t\tvar mn_v := Vector3(INF, INF, INF)
\t\t\tvar mx_v := Vector3(-INF, -INF, -INF)
\t\t\tfor k in count:
\t\t\t\tvar off := base_off + k * stride
\t\t\t\tvar p := Vector3(bin_data.decode_float(off), bin_data.decode_float(off + 4), bin_data.decode_float(off + 8))
\t\t\t\tvar fixed := ref_pos + up_dir * (p - ref_pos).dot(up_dir)
\t\t\t\tbin_data.encode_float(off, fixed.x)
\t\t\t\tbin_data.encode_float(off + 4, fixed.y)
\t\t\t\tbin_data.encode_float(off + 8, fixed.z)
\t\t\t\tmn_v = mn_v.min(fixed)
\t\t\t\tmx_v = mx_v.max(fixed)
\t\t\tacc["min"] = [mn_v.x, mn_v.y, mn_v.z]
\t\t\tacc["max"] = [mx_v.x, mx_v.y, mx_v.z]
\t\t\tstripped = true
\treturn stripped
`;

export const INPUT_MAP_BUILDER_GD = `@tool
class_name ForgeArmInputMapBuilder
extends RefCounted

## Writes preset or custom InputMap actions directly into Godot ProjectSettings
## and reloads runtime InputMap immediately.


static func get_preset_bindings(preset_id: String = "tactical_shooter") -> Array[Dictionary]:
\tmatch preset_id:
\t\t"arcade_fps":
\t\t\treturn [
\t\t\t\t{"action": "move_forward", "keys": ["W", "Up"]},
\t\t\t\t{"action": "move_backward", "keys": ["S", "Down"]},
\t\t\t\t{"action": "move_left", "keys": ["A", "Left"]},
\t\t\t\t{"action": "move_right", "keys": ["D", "Right"]},
\t\t\t\t{"action": "jump", "keys": ["Space"]},
\t\t\t\t{"action": "sprint", "keys": ["Shift"]},
\t\t\t\t{"action": "crouch", "keys": ["C"]},
\t\t\t\t{"action": "fire", "keys": ["LeftClick"]},
\t\t\t\t{"action": "aim", "keys": ["RightClick"]},
\t\t\t\t{"action": "reload", "keys": ["R"]},
\t\t\t\t{"action": "camera_next", "keys": ["V"]},
\t\t\t\t{"action": "camera_toggle_shoulder", "keys": ["Q"]},
\t\t\t\t{"action": "toggle_weapon_rig", "keys": ["B"]},
\t\t\t]
\t\t"action_tps":
\t\t\treturn [
\t\t\t\t{"action": "move_forward", "keys": ["W"]},
\t\t\t\t{"action": "move_backward", "keys": ["S"]},
\t\t\t\t{"action": "move_left", "keys": ["A"]},
\t\t\t\t{"action": "move_right", "keys": ["D"]},
\t\t\t\t{"action": "jump", "keys": ["Space"]},
\t\t\t\t{"action": "sprint", "keys": ["Shift"]},
\t\t\t\t{"action": "crouch", "keys": ["Ctrl"]},
\t\t\t\t{"action": "fire", "keys": ["LeftClick"]},
\t\t\t\t{"action": "aim", "keys": ["RightClick"]},
\t\t\t\t{"action": "reload", "keys": ["R"]},
\t\t\t\t{"action": "camera_next", "keys": ["C"]},
\t\t\t\t{"action": "camera_toggle_shoulder", "keys": ["Tab"]},
\t\t\t\t{"action": "toggle_weapon_rig", "keys": ["B"]},
\t\t\t]
\t\t"top_down_twinstick":
\t\t\treturn [
\t\t\t\t{"action": "move_forward", "keys": ["W", "Up"]},
\t\t\t\t{"action": "move_backward", "keys": ["S", "Down"]},
\t\t\t\t{"action": "move_left", "keys": ["A", "Left"]},
\t\t\t\t{"action": "move_right", "keys": ["D", "Right"]},
\t\t\t\t{"action": "jump", "keys": ["Space"]},
\t\t\t\t{"action": "sprint", "keys": ["Shift"]},
\t\t\t\t{"action": "crouch", "keys": ["C"]},
\t\t\t\t{"action": "fire", "keys": ["LeftClick"]},
\t\t\t\t{"action": "aim", "keys": ["RightClick"]},
\t\t\t\t{"action": "reload", "keys": ["R"]},
\t\t\t\t{"action": "camera_next", "keys": ["V"]},
\t\t\t\t{"action": "camera_toggle_shoulder", "keys": ["Q"]},
\t\t\t\t{"action": "toggle_weapon_rig", "keys": ["B"]},
\t\t\t]
\t\t"heavy_milsim":
\t\t\treturn [
\t\t\t\t{"action": "move_forward", "keys": ["W"]},
\t\t\t\t{"action": "move_backward", "keys": ["S"]},
\t\t\t\t{"action": "move_left", "keys": ["A"]},
\t\t\t\t{"action": "move_right", "keys": ["D"]},
\t\t\t\t{"action": "jump", "keys": ["Space"]},
\t\t\t\t{"action": "sprint", "keys": ["Shift"]},
\t\t\t\t{"action": "crouch", "keys": ["Ctrl", "C"]},
\t\t\t\t{"action": "fire", "keys": ["LeftClick"]},
\t\t\t\t{"action": "aim", "keys": ["RightClick"]},
\t\t\t\t{"action": "reload", "keys": ["R"]},
\t\t\t\t{"action": "camera_next", "keys": ["V"]},
\t\t\t\t{"action": "camera_toggle_shoulder", "keys": ["E"]},
\t\t\t\t{"action": "toggle_weapon_rig", "keys": ["B"]},
\t\t\t]
\t\t_:
\t\t\treturn [
\t\t\t\t{"action": "move_forward", "keys": ["W", "Up"]},
\t\t\t\t{"action": "move_backward", "keys": ["S", "Down"]},
\t\t\t\t{"action": "move_left", "keys": ["A", "Left"]},
\t\t\t\t{"action": "move_right", "keys": ["D", "Right"]},
\t\t\t\t{"action": "jump", "keys": ["Space"]},
\t\t\t\t{"action": "sprint", "keys": ["Shift"]},
\t\t\t\t{"action": "crouch", "keys": ["C", "Ctrl"]},
\t\t\t\t{"action": "fire", "keys": ["LeftClick"]},
\t\t\t\t{"action": "aim", "keys": ["RightClick"]},
\t\t\t\t{"action": "reload", "keys": ["R"]},
\t\t\t\t{"action": "camera_next", "keys": ["V"]},
\t\t\t\t{"action": "camera_toggle_shoulder", "keys": ["Q"]},
\t\t\t\t{"action": "toggle_weapon_rig", "keys": ["B"]},
\t\t\t]


static func apply_input_map(bindings: Array, deadzone: float = 0.2) -> Dictionary:
\tvar applied: Array[String] = []
\tfor row_v in bindings:
\t\tif not (row_v is Dictionary):
\t\t\tcontinue
\t\tvar row := row_v as Dictionary
\t\tvar action := str(row.get("action", "")).strip_edges()
\t\tif action.is_empty():
\t\t\tcontinue
\t\tvar keys_v: Variant = row.get("keys", [])
\t\tvar events: Array[InputEvent] = []
\t\tif keys_v is Array:
\t\t\tfor k_v in (keys_v as Array):
\t\t\t\tvar ev := _token_to_input_event(str(k_v))
\t\t\t\tif ev != null:
\t\t\t\t\tevents.append(ev)
\t\tif events.is_empty():
\t\t\tcontinue
\t\tProjectSettings.set_setting("input/" + action, {
\t\t\t"deadzone": clampf(deadzone, 0.05, 0.9),
\t\t\t"events": events,
\t\t})
\t\tapplied.append(action)

\tvar save_err := ProjectSettings.save()
\tInputMap.load_from_project_settings()
\treturn {
\t\t"ok": save_err == OK,
\t\t"applied_actions": applied,
\t\t"count": applied.size(),
\t}


static func _token_to_input_event(token: String) -> InputEvent:
\tvar t := token.strip_edges().to_lower()
\tif t.is_empty():
\t\treturn null

\tif t == "leftclick" or t == "mouse1" or t == "lmb":
\t\tvar mb := InputEventMouseButton.new()
\t\tmb.button_index = MOUSE_BUTTON_LEFT
\t\treturn mb
\tif t == "rightclick" or t == "mouse2" or t == "rmb":
\t\tvar mb := InputEventMouseButton.new()
\t\tmb.button_index = MOUSE_BUTTON_RIGHT
\t\treturn mb
\tif t == "middleclick" or t == "mouse3" or t == "mmb":
\t\tvar mb := InputEventMouseButton.new()
\t\tmb.button_index = MOUSE_BUTTON_MIDDLE
\t\treturn mb

\tvar key_ev := InputEventKey.new()
\tvar kc := _lookup_keycode(t)
\tif kc == KEY_NONE:
\t\treturn null
\tkey_ev.physical_keycode = kc
\treturn key_ev


static func _lookup_keycode(t: String) -> Key:
\tmatch t:
\t\t"space": return KEY_SPACE
\t\t"shift", "leftshift": return KEY_SHIFT
\t\t"ctrl", "control": return KEY_CTRL
\t\t"alt": return KEY_ALT
\t\t"tab": return KEY_TAB
\t\t"enter", "return": return KEY_ENTER
\t\t"esc", "escape": return KEY_ESCAPE
\t\t"up", "arrowup": return KEY_UP
\t\t"down", "arrowdown": return KEY_DOWN
\t\t"left", "arrowleft": return KEY_LEFT
\t\t"right", "arrowright": return KEY_RIGHT
\t\t"a": return KEY_A
\t\t"b": return KEY_B
\t\t"c": return KEY_C
\t\t"d": return KEY_D
\t\t"e": return KEY_E
\t\t"f": return KEY_F
\t\t"g": return KEY_G
\t\t"h": return KEY_H
\t\t"i": return KEY_I
\t\t"j": return KEY_J
\t\t"k": return KEY_K
\t\t"l": return KEY_L
\t\t"m": return KEY_M
\t\t"n": return KEY_N
\t\t"o": return KEY_O
\t\t"p": return KEY_P
\t\t"q": return KEY_Q
\t\t"r": return KEY_R
\t\t"s": return KEY_S
\t\t"t": return KEY_T
\t\t"u": return KEY_U
\t\t"v": return KEY_V
\t\t"w": return KEY_W
\t\t"x": return KEY_X
\t\t"y": return KEY_Y
\t\t"z": return KEY_Z
\t\t"0": return KEY_0
\t\t"1": return KEY_1
\t\t"2": return KEY_2
\t\t"3": return KEY_3
\t\t"4": return KEY_4
\t\t"5": return KEY_5
\t\t"6": return KEY_6
\t\t"7": return KEY_7
\t\t"8": return KEY_8
\t\t"9": return KEY_9
\tvar found := OS.find_keycode_from_string(t.to_upper())
\treturn found
`;

export const ANIM_RIG_BUILDER_GD = `@tool
class_name ForgeArmAnimRigBuilder
extends RefCounted

## Mixamo animation classifier + AnimationTree StateMachine / BlendSpace2D / OneShot builder.
## Clones GLB Animation resources into an editable scene AnimationLibrary so loop modes
## persist cleanly in .tscn and smooth crossfades work across all states.

const LOOPING_SLOTS := {
\t"idle": true,
\t"idle_aim": true,
\t"crouch_idle": true,
\t"crouch_aim": true,
\t"walk_fwd": true,
\t"walk_back": true,
\t"walk_left": true,
\t"walk_right": true,
\t"walk_fwd_left": true,
\t"walk_fwd_right": true,
\t"walk_back_left": true,
\t"walk_back_right": true,
\t"run_fwd": true,
\t"run_back": true,
\t"run_left": true,
\t"run_right": true,
\t"run_fwd_left": true,
\t"run_fwd_right": true,
\t"run_back_left": true,
\t"run_back_right": true,
\t"sprint_fwd": true,
\t"sprint_left": true,
\t"sprint_right": true,
\t"sprint_fwd_left": true,
\t"sprint_fwd_right": true,
\t"crouch_walk_fwd": true,
\t"crouch_walk_back": true,
\t"crouch_walk_left": true,
\t"crouch_walk_right": true,
\t"turn_left": true,
\t"turn_right": true,
\t"jump_loop": true,
}

const SLOT_PATTERNS := {
\t"idle_aim": ["idle_aim", "aim_idle", "idle_aiming", "rifle_aiming_idle", "aiming_idle"],
\t"crouch_aim": ["crouch_aim", "idle_crouching_aiming", "crouch_aiming_idle", "crouching_aim"],
\t"crouch_idle": ["crouch_idle", "idle_crouch", "idle_crouching", "crouching_idle", "rifle_crouch_idle"],
\t"idle": ["idle", "rifle_idle", "standing_idle", "breathing_idle"],
\t"turn_left": ["turn_left", "rifle_turn_left", "left_turn", "turn_90_left", "turning_left"],
\t"turn_right": ["turn_right", "rifle_turn_right", "right_turn", "turn_90_right", "turning_right"],
\t"walk_fwd_left": ["walk_forward_left", "walk_fwd_left", "walking_forward_left"],
\t"walk_fwd_right": ["walk_forward_right", "walk_fwd_right", "walking_forward_right"],
\t"walk_back_left": ["walk_backward_left", "walk_back_left", "walking_backward_left"],
\t"walk_back_right": ["walk_backward_right", "walk_back_right", "walking_backward_right"],
\t"walk_fwd": ["walk_forward", "walking_forward", "rifle_walk", "walking", "walk"],
\t"walk_back": ["walk_backward", "walk_back", "walking_backwards", "walk_backwards"],
\t"walk_left": ["walk_left", "strafe_walk_left", "walking_left"],
\t"walk_right": ["walk_right", "strafe_walk_right", "walking_right"],
\t"run_fwd_left": ["run_forward_left", "run_fwd_left"],
\t"run_fwd_right": ["run_forward_right", "run_fwd_right"],
\t"run_back_left": ["run_backward_left", "run_back_left"],
\t"run_back_right": ["run_backward_right", "run_back_right"],
\t"run_fwd": ["run_forward", "rifle_run", "running", "run"],
\t"run_back": ["run_backward", "run_back", "run_backwards"],
\t"run_left": ["run_left", "strafe_left", "strafe_run_left"],
\t"run_right": ["run_right", "strafe_right", "strafe_run_right"],
\t"sprint_fwd_left": ["sprint_forward_left"],
\t"sprint_fwd_right": ["sprint_forward_right"],
\t"sprint_fwd": ["sprint_forward", "rifle_sprint", "sprint", "sprinting"],
\t"sprint_left": ["sprint_left"],
\t"sprint_right": ["sprint_right"],
\t"crouch_walk_fwd": ["crouch_walk_forward", "walk_crouch_forward", "crouch_walk", "crouch_run", "crouched_walking"],
\t"crouch_walk_back": ["crouch_walk_backward", "walk_crouch_backward", "crouch_walk_back"],
\t"crouch_walk_left": ["crouch_walk_left", "walk_crouch_left", "crouch_strafe_left"],
\t"crouch_walk_right": ["crouch_walk_right", "walk_crouch_right", "crouch_strafe_right"],
\t"jump_start": ["jump_up", "jump_start", "rifle_jump_up", "jump"],
\t"jump_loop": ["jump_loop", "falling", "in_air", "fall_loop"],
\t"jump_land": ["jump_down", "jump_land", "landing", "hard_landing"],
\t"fire": ["fire", "firing_rifle", "fire_rifle", "firing", "shoot", "rifle_fire"],
\t"reload": ["reload", "reloading", "rifle_reload"],
\t"equip": ["equip", "draw", "holster", "unholster"],
\t"death": ["death_from_front", "death_from_the_front", "death", "dying", "rifle_death"],
}


static func auto_map_mixamo_animations(anim_names: Array) -> Dictionary:
\tvar mapped: Dictionary = {}
\tvar norm_anims: Array[Dictionary] = []
\tfor a_v in anim_names:
\t\tvar raw := str(a_v)
\t\tvar clean := raw.to_lower().replace(" ", "_").replace("-", "_")
\t\tnorm_anims.append({"raw": raw, "clean": clean})

\tfor slot_v in SLOT_PATTERNS.keys():
\t\tvar slot := str(slot_v)
\t\tvar patterns: Array = SLOT_PATTERNS[slot]
\t\tvar slot_wants_crouch := slot.contains("crouch")
\t\tvar slot_wants_left := slot.contains("left")
\t\tvar slot_wants_right := slot.contains("right")
\t\tvar slot_wants_back := slot.contains("back")
\t\tvar best_raw := ""
\t\tvar best_score := 0
\t\tfor entry in norm_anims:
\t\t\tvar raw := str(entry["raw"])
\t\t\tvar clean := str(entry["clean"])
\t\t\tfor p_idx in patterns.size():
\t\t\t\tvar pat := str(patterns[p_idx])
\t\t\t\tvar sc := -1
\t\t\t\tif clean == pat:
\t\t\t\t\tsc = 1000 - p_idx * 10
\t\t\t\telif clean.begins_with(pat):
\t\t\t\t\tsc = 700 - p_idx * 10 - clean.length()
\t\t\t\telif clean.find(pat) >= 0:
\t\t\t\t\tsc = 450 - p_idx * 10 - clean.length()
\t\t\t\tif sc > 0:
\t\t\t\t\tif not slot_wants_crouch and clean.contains("crouch"):
\t\t\t\t\t\tsc -= 500
\t\t\t\t\tif not slot_wants_left and clean.contains("left"):
\t\t\t\t\t\tsc -= 350
\t\t\t\t\tif not slot_wants_right and clean.contains("right"):
\t\t\t\t\t\tsc -= 350
\t\t\t\t\tif not slot_wants_back and clean.contains("back"):
\t\t\t\t\t\tsc -= 350
\t\t\t\t\tif slot == "idle" and clean.contains("aim"):
\t\t\t\t\t\tsc -= 180
\t\t\t\tif sc > best_score:
\t\t\t\t\tbest_score = sc
\t\t\t\t\tbest_raw = raw
\t\tif not best_raw.is_empty():
\t\t\tmapped[slot] = best_raw

\treturn mapped


static func find_animation_player(root: Node) -> AnimationPlayer:
\tvar stack: Array[Node] = [root]
\twhile not stack.is_empty():
\t\tvar n := stack.pop_back()
\t\tif n is AnimationPlayer:
\t\t\treturn n as AnimationPlayer
\t\tfor ch in n.get_children():
\t\t\tstack.append(ch)
\treturn null


static func build_animation_rig(
\tscene_root: Node,
\tanim_player: AnimationPlayer,
\tskeleton: Skeleton3D,
\tslot_map: Dictionary,
\tconfig: Dictionary,
\tupper_body_bones: Array[int]
) -> Dictionary:
\tif anim_player == null:
\t\treturn {"ok": false, "error": "No AnimationPlayer found inside character rig."}

\tvar available := anim_player.get_animation_list()
\tif available.is_empty():
\t\treturn {"ok": false, "error": "AnimationPlayer contains 0 animation clips."}

\t# Resolve effective mapping (user custom overrides merged with Mixamo auto-map)
\tvar auto_m := auto_map_mixamo_animations(available)
\tvar eff_map := auto_m.duplicate(true)
\tfor k_v in slot_map.keys():
\t\tvar val := str(slot_map[k_v]).strip_edges()
\t\tif not val.is_empty() and anim_player.has_animation(val):
\t\t\teff_map[str(k_v)] = val

\t# Fallbacks so Grounded blend space always has usable clips
\tvar fallback_idle := str(eff_map.get("idle", eff_map.get("idle_aim", available[0])))
\tif not eff_map.has("idle"):
\t\teff_map["idle"] = fallback_idle
\tif not eff_map.has("idle_aim"):
\t\teff_map["idle_aim"] = fallback_idle
\tif not eff_map.has("walk_fwd"):
\t\teff_map["walk_fwd"] = str(eff_map.get("run_fwd", fallback_idle))
\tif not eff_map.has("run_fwd"):
\t\teff_map["run_fwd"] = str(eff_map.get("walk_fwd", fallback_idle))

\t# Clone animations into an editable AnimationLibrary so loop modes & In-Place root lock save into .tscn cleanly
\tvar editable_lib := AnimationLibrary.new()
\tvar reverse_loop: Dictionary = {}
\tfor s_v in eff_map.keys():
\t\tvar s_name := str(s_v)
\t\tif LOOPING_SLOTS.get(s_name, false):
\t\t\treverse_loop[str(eff_map[s_v])] = true

\tvar force_in_place := bool(config.get("force_in_place", true))
\tvar death_clip := str(eff_map.get("death", ""))
\tvar skel_local_up := _compute_skel_local_up(scene_root, skeleton)
\tvar in_place_stripped := 0

\tfor a_name in available:
\t\tvar orig := anim_player.get_animation(a_name)
\t\tif orig != null:
\t\t\tvar dup := orig.duplicate(true) as Animation
\t\t\tvar clip_str := String(a_name)
\t\t\tif reverse_loop.has(clip_str):
\t\t\t\tdup.loop_mode = Animation.LOOP_LINEAR
\t\t\telse:
\t\t\t\tdup.loop_mode = Animation.LOOP_NONE
\t\t\tif force_in_place and clip_str != death_clip and not ForgeArmGlbMerger._is_death_clip_name(clip_str):
\t\t\t\tif _strip_horizontal_root_motion(dup, scene_root, anim_player, skeleton, skel_local_up):
\t\t\t\t\tin_place_stripped += 1
\t\t\teditable_lib.add_animation(a_name, dup)

\tfor lib_name in anim_player.get_animation_library_list():
\t\tanim_player.remove_animation_library(lib_name)
\tanim_player.add_animation_library("", editable_lib)

\tvar xfade := clampf(float(config.get("xfade_time", 0.16)), 0.02, 0.6)
\tvar upper_blend := bool(config.get("upper_body_actions", true))

\t# Create or replace AnimationTree
\tvar anim_tree := scene_root.get_node_or_null("AnimationTree") as AnimationTree
\tif anim_tree == null:
\t\tanim_tree = AnimationTree.new()
\t\tanim_tree.name = "AnimationTree"
\t\tscene_root.add_child(anim_tree)
\tanim_tree.owner = scene_root
\tanim_tree.anim_player = anim_tree.get_path_to(anim_player)

\tvar blend_tree := AnimationNodeBlendTree.new()
\tvar sm := AnimationNodeStateMachine.new()

\t# 1. Grounded 2D BlendSpace (X = Strafe -1..1, Y = Forward/Back -1..2 where 1=Run, 2=Sprint)
\tvar bs_ground := _make_grounded_blendspace(eff_map)
\tsm.add_node("Grounded", bs_ground, Vector2(180, 120))

\t# 2. Crouch 2D BlendSpace
\tvar bs_crouch := _make_crouch_blendspace(eff_map)
\tsm.add_node("Crouch", bs_crouch, Vector2(180, 280))

\t# 3. Jump states
\tvar has_jump_start := eff_map.has("jump_start")
\tvar has_jump_loop := eff_map.has("jump_loop")
\tvar has_jump_land := eff_map.has("jump_land")

\tif has_jump_start:
\t\tvar n_js := AnimationNodeAnimation.new()
\t\tn_js.animation = StringName(str(eff_map["jump_start"]))
\t\tsm.add_node("JumpStart", n_js, Vector2(420, 40))

\tvar jump_loop_clip := str(eff_map.get("jump_loop", eff_map.get("jump_start", fallback_idle)))
\tvar n_jl := AnimationNodeAnimation.new()
\tn_jl.animation = StringName(jump_loop_clip)
\tsm.add_node("JumpLoop", n_jl, Vector2(620, 40))

\tif has_jump_land:
\t\tvar n_jd := AnimationNodeAnimation.new()
\t\tn_jd.animation = StringName(str(eff_map["jump_land"]))
\t\tsm.add_node("JumpLand", n_jd, Vector2(620, 200))

\tvar has_turn_left := eff_map.has("turn_left")
\tvar has_turn_right := eff_map.has("turn_right")
\tif has_turn_left:
\t\tvar n_tl := AnimationNodeAnimation.new()
\t\tn_tl.animation = StringName(str(eff_map["turn_left"]))
\t\tsm.add_node("TurnLeft", n_tl, Vector2(-20, 40))
\t\t_add_xfade(sm, "Grounded", "TurnLeft", xfade * 0.6)
\t\t_add_xfade(sm, "TurnLeft", "Grounded", xfade * 0.65)
\tif has_turn_right:
\t\tvar n_tr := AnimationNodeAnimation.new()
\t\tn_tr.animation = StringName(str(eff_map["turn_right"]))
\t\tsm.add_node("TurnRight", n_tr, Vector2(-20, 220))
\t\t_add_xfade(sm, "Grounded", "TurnRight", xfade * 0.6)
\t\t_add_xfade(sm, "TurnRight", "Grounded", xfade * 0.65)

\tif eff_map.has("death"):
\t\tvar n_die := AnimationNodeAnimation.new()
\t\tn_die.animation = StringName(str(eff_map["death"]))
\t\tsm.add_node("Death", n_die, Vector2(420, 340))

\t# Smooth StateMachine crossfade transitions
\t_add_xfade(sm, "Start", "Grounded", 0.0, AnimationNodeStateMachineTransition.SWITCH_MODE_IMMEDIATE)
\t_add_xfade(sm, "Grounded", "Crouch", xfade)
\t_add_xfade(sm, "Crouch", "Grounded", xfade)

\tif has_jump_start:
\t\t_add_xfade(sm, "Grounded", "JumpStart", xfade * 0.65)
\t\t_add_xfade(sm, "Crouch", "JumpStart", xfade * 0.65)
\t\t_add_xfade(sm, "JumpStart", "JumpLoop", xfade * 0.85, AnimationNodeStateMachineTransition.SWITCH_MODE_AT_END)
\telse:
\t\t_add_xfade(sm, "Grounded", "JumpLoop", xfade * 0.75)
\t\t_add_xfade(sm, "Crouch", "JumpLoop", xfade * 0.75)

\tif has_jump_land:
\t\t_add_xfade(sm, "JumpLoop", "JumpLand", xfade * 0.6)
\t\t_add_xfade(sm, "JumpLand", "Grounded", xfade, AnimationNodeStateMachineTransition.SWITCH_MODE_AT_END)
\telse:
\t\t_add_xfade(sm, "JumpLoop", "Grounded", xfade)

\tif eff_map.has("death"):
\t\t_add_xfade(sm, "Grounded", "Death", xfade)
\t\t_add_xfade(sm, "Crouch", "Death", xfade)
\t\t_add_xfade(sm, "JumpLoop", "Death", xfade)

\tblend_tree.add_node("Locomotion", sm, Vector2(60, 120))
\tvar last_node := "Locomotion"

\t# 4. Upper-Body OneShot for Reload & Fire (with smooth fade-in / fade-out)
\tvar skel_prefix := _compute_skel_track_prefix(anim_player, skeleton)
\tif eff_map.has("reload"):
\t\tvar n_rel := AnimationNodeAnimation.new()
\t\tn_rel.animation = StringName(str(eff_map["reload"]))
\t\tvar os_rel := AnimationNodeOneShot.new()
\t\tos_rel.fadein_time = xfade * 0.7
\t\tos_rel.fadeout_time = xfade * 0.9
\t\tos_rel.autorestart = false
\t\tif upper_blend and not upper_body_bones.is_empty():
\t\t\t_apply_upper_body_filter(os_rel, skeleton, skel_prefix, upper_body_bones)
\t\tblend_tree.add_node("ReloadClip", n_rel, Vector2(220, 320))
\t\tblend_tree.add_node("ReloadShot", os_rel, Vector2(360, 140))
\t\tblend_tree.connect_node("ReloadShot", 0, last_node)
\t\tblend_tree.connect_node("ReloadShot", 1, "ReloadClip")
\t\tlast_node = "ReloadShot"

\tif eff_map.has("fire"):
\t\tvar n_fire := AnimationNodeAnimation.new()
\t\tn_fire.animation = StringName(str(eff_map["fire"]))
\t\tvar os_fire := AnimationNodeOneShot.new()
\t\tos_fire.fadein_time = 0.04
\t\tos_fire.fadeout_time = xfade * 0.75
\t\tos_fire.autorestart = false
\t\tif upper_blend and not upper_body_bones.is_empty():
\t\t\t_apply_upper_body_filter(os_fire, skeleton, skel_prefix, upper_body_bones)
\t\tblend_tree.add_node("FireClip", n_fire, Vector2(460, 320))
\t\tblend_tree.add_node("FireShot", os_fire, Vector2(600, 140))
\t\tblend_tree.connect_node("FireShot", 0, last_node)
\t\tblend_tree.connect_node("FireShot", 1, "FireClip")
\t\tlast_node = "FireShot"

\tblend_tree.connect_node("output", 0, last_node)
\tanim_tree.tree_root = blend_tree
\tanim_tree.active = true

\treturn {
\t\t"ok": true,
\t\t"mapped_slots": eff_map,
\t\t"in_place_stripped": in_place_stripped,
\t\t"has_reload": eff_map.has("reload"),
\t\t"has_fire": eff_map.has("fire"),
\t\t"has_death": eff_map.has("death"),
\t\t"has_turn_left": has_turn_left,
\t\t"has_turn_right": has_turn_right,
\t}


static func _make_grounded_blendspace(m: Dictionary) -> AnimationNodeBlendSpace2D:
\tvar bs := AnimationNodeBlendSpace2D.new()
\tbs.blend_mode = AnimationNodeBlendSpace2D.BLEND_MODE_INTERPOLATED
\tbs.min_space = Vector2(-1.6, -1.6)
\tbs.max_space = Vector2(1.6, 2.2)

\tvar pts := [
\t\t[Vector2(0.0, 0.0), str(m.get("idle_aim", m.get("idle", "")))],
\t\t[Vector2(0.0, 0.5), str(m.get("walk_fwd", m.get("run_fwd", "")))],
\t\t[Vector2(0.0, -0.5), str(m.get("walk_back", m.get("run_back", m.get("walk_fwd", ""))))],
\t\t[Vector2(-0.5, 0.0), str(m.get("walk_left", m.get("run_left", m.get("walk_fwd", ""))))],
\t\t[Vector2(0.5, 0.0), str(m.get("walk_right", m.get("run_right", m.get("walk_fwd", ""))))],
\t\t[Vector2(0.0, 1.0), str(m.get("run_fwd", m.get("walk_fwd", "")))],
\t\t[Vector2(0.0, -1.0), str(m.get("run_back", m.get("walk_back", m.get("run_fwd", ""))))],
\t\t[Vector2(-1.0, 0.0), str(m.get("run_left", m.get("walk_left", m.get("run_fwd", ""))))],
\t\t[Vector2(1.0, 0.0), str(m.get("run_right", m.get("walk_right", m.get("run_fwd", ""))))],
\t\t[Vector2(-0.75, 0.75), str(m.get("run_fwd_left", m.get("run_fwd", "")))],
\t\t[Vector2(0.75, 0.75), str(m.get("run_fwd_right", m.get("run_fwd", "")))],
\t\t[Vector2(-0.75, -0.75), str(m.get("run_back_left", m.get("run_back", m.get("run_fwd", ""))))],
\t\t[Vector2(0.75, -0.75), str(m.get("run_back_right", m.get("run_back", m.get("run_fwd", ""))))],
\t\t[Vector2(0.0, 2.0), str(m.get("sprint_fwd", m.get("run_fwd", "")))],
\t\t[Vector2(-1.3, 1.5), str(m.get("sprint_fwd_left", m.get("sprint_left", m.get("sprint_fwd", m.get("run_fwd", "")))))],
\t\t[Vector2(1.3, 1.5), str(m.get("sprint_fwd_right", m.get("sprint_right", m.get("sprint_fwd", m.get("run_fwd", "")))))],
\t]
\tfor p in pts:
\t\tvar clip := str(p[1])
\t\tif clip.is_empty():
\t\t\tcontinue
\t\tvar node := AnimationNodeAnimation.new()
\t\tnode.animation = StringName(clip)
\t\tbs.add_blend_point(node, p[0] as Vector2)
\treturn bs


static func _make_crouch_blendspace(m: Dictionary) -> AnimationNodeBlendSpace2D:
\tvar bs := AnimationNodeBlendSpace2D.new()
\tbs.blend_mode = AnimationNodeBlendSpace2D.BLEND_MODE_INTERPOLATED
\tbs.min_space = Vector2(-1.2, -1.2)
\tbs.max_space = Vector2(1.2, 1.2)
\tvar c_idle := str(m.get("crouch_aim", m.get("crouch_idle", m.get("idle", ""))))
\tvar c_fwd := str(m.get("crouch_walk_fwd", m.get("walk_fwd", c_idle)))
\tvar pts := [
\t\t[Vector2(0.0, 0.0), c_idle],
\t\t[Vector2(0.0, 1.0), c_fwd],
\t\t[Vector2(0.0, -1.0), str(m.get("crouch_walk_back", m.get("walk_back", c_fwd)))],
\t\t[Vector2(-1.0, 0.0), str(m.get("crouch_walk_left", m.get("walk_left", c_fwd)))],
\t\t[Vector2(1.0, 0.0), str(m.get("crouch_walk_right", m.get("walk_right", c_fwd)))],
\t]
\tfor p in pts:
\t\tvar clip := str(p[1])
\t\tif clip.is_empty():
\t\t\tcontinue
\t\tvar node := AnimationNodeAnimation.new()
\t\tnode.animation = StringName(clip)
\t\tbs.add_blend_point(node, p[0] as Vector2)
\treturn bs


static func _add_xfade(
\tsm: AnimationNodeStateMachine,
\tfrom_state: String,
\tto_state: String,
\txfade: float,
\tswitch_mode: AnimationNodeStateMachineTransition.SwitchMode = AnimationNodeStateMachineTransition.SWITCH_MODE_IMMEDIATE
) -> void:
\tvar tr := AnimationNodeStateMachineTransition.new()
\ttr.xfade_time = xfade
\ttr.switch_mode = switch_mode
\tsm.add_transition(from_state, to_state, tr)


static func _compute_skel_track_prefix(anim_player: AnimationPlayer, skeleton: Skeleton3D) -> String:
\tvar root_node := anim_player.get_node_or_null(anim_player.root_node)
\tif root_node == null:
\t\troot_node = anim_player.get_parent()
\tif root_node == null:
\t\treturn skeleton.name
\treturn String(root_node.get_path_to(skeleton))


static func _apply_upper_body_filter(
\tnode: AnimationNode,
\tskeleton: Skeleton3D,
\tskel_prefix: String,
\tupper_indices: Array[int]
) -> void:
\tnode.filter_enabled = true
\tfor b_idx in upper_indices:
\t\tif b_idx >= 0 and b_idx < skeleton.get_bone_count():
\t\t\tvar p := NodePath("%s:%s" % [skel_prefix, skeleton.get_bone_name(b_idx)])
\t\t\tnode.set_filter_path(p, true)


static func _compute_skel_local_up(scene_root: Node, target_node: Node) -> Vector3:
\tvar basis_acc := Basis.IDENTITY
\tvar chain: Array[Node3D] = []
\tvar cur: Node = target_node
\twhile cur != null and cur != scene_root:
\t\tif cur is Node3D:
\t\t\tchain.push_front(cur as Node3D)
\t\tcur = cur.get_parent()
\tfor nd in chain:
\t\tbasis_acc = basis_acc * nd.transform.basis
\tvar up := (basis_acc.orthonormalized().inverse() * Vector3.UP).normalized()
\treturn up if up.length_squared() > 0.1 else Vector3.UP


static func _strip_horizontal_root_motion(
\tanim: Animation,
\tscene_root: Node,
\tanim_player: AnimationPlayer,
\tskeleton: Skeleton3D,
\tskel_local_up: Vector3
) -> bool:
\tvar root_node := anim_player.get_node_or_null(anim_player.root_node)
\tif root_node == null:
\t\troot_node = anim_player.get_parent()

\tvar root_bone_name := skeleton.get_bone_name(0) if skeleton != null and skeleton.get_bone_count() > 0 else ""
\tvar hips_scale := 1.0
\tif skeleton != null:
\t\tfor bi in skeleton.get_bone_count():
\t\t\tvar b_name := skeleton.get_bone_name(bi)
\t\t\tvar bk := ForgeArmGlbMerger._normalize_bone_key(b_name)
\t\t\tif ForgeArmGlbMerger._is_root_or_hips_bone_key(bk) or bi == 0:
\t\t\t\tvar rest_len := skeleton.get_bone_rest(bi).origin.length()
\t\t\t\tif rest_len > 0.05:
\t\t\t\t\thips_scale = rest_len
\t\t\t\t\tbreak

\tvar thresh := maxf(0.06 * hips_scale, 0.04)
\tvar modified := false

\tfor t_idx in anim.get_track_count():
\t\tvar t_type := anim.track_get_type(t_idx)
\t\tvar np := anim.track_get_path(t_idx)
\t\tvar sub := String(np.get_concatenated_subnames())
\t\tvar is_pos3d := t_type == Animation.TYPE_POSITION_3D
\t\tvar is_val_pos := (t_type == Animation.TYPE_VALUE and sub == "position")
\t\tif not is_pos3d and not is_val_pos:
\t\t\tcontinue

\t\tvar key_count := anim.track_get_key_count(t_idx)
\t\tif key_count <= 1:
\t\t\tcontinue

\t\tvar up_dir := skel_local_up
\t\tvar has_rest := false
\t\tvar ref_pos := Vector3.ZERO
\t\tvar should_check := false
\t\tvar local_thresh := thresh

\t\tif is_pos3d and np.get_subname_count() > 0:
\t\t\tvar bk := ForgeArmGlbMerger._normalize_bone_key(sub)
\t\t\tif ForgeArmGlbMerger._is_root_or_hips_bone_key(bk) or (not root_bone_name.is_empty() and sub == root_bone_name):
\t\t\t\tshould_check = true
\t\t\t\tif skeleton != null:
\t\t\t\t\tvar b_idx := skeleton.find_bone(sub)
\t\t\t\t\tif b_idx >= 0:
\t\t\t\t\t\tref_pos = skeleton.get_bone_rest(b_idx).origin
\t\t\t\t\t\thas_rest = true
\t\telif (is_pos3d and np.get_subname_count() == 0) or is_val_pos:
\t\t\tshould_check = true
\t\t\tlocal_thresh = 0.04
\t\t\tif root_node != null:
\t\t\t\tvar node_path_only := NodePath(np.get_concatenated_names())
\t\t\t\tvar target_nd := root_node.get_node_or_null(node_path_only)
\t\t\t\tif target_nd != null:
\t\t\t\t\tup_dir = _compute_skel_local_up(scene_root, target_nd)

\t\tif not should_check:
\t\t\tcontinue

\t\tvar first_v: Variant = anim.track_get_key_value(t_idx, 0)
\t\tif not (first_v is Vector3):
\t\t\tcontinue
\t\tif not has_rest:
\t\t\tref_pos = first_v as Vector3

\t\tvar max_h := 0.0
\t\tfor k in key_count:
\t\t\tvar kv: Variant = anim.track_get_key_value(t_idx, k)
\t\t\tif kv is Vector3:
\t\t\t\tvar delta := (kv as Vector3) - ref_pos
\t\t\t\tvar horiz := delta - up_dir * delta.dot(up_dir)
\t\t\t\tmax_h = maxf(max_h, horiz.length())

\t\tif max_h > local_thresh:
\t\t\tfor k in key_count:
\t\t\t\tvar kv: Variant = anim.track_get_key_value(t_idx, k)
\t\t\t\tif kv is Vector3:
\t\t\t\t\tvar v := kv as Vector3
\t\t\t\t\tvar fixed := ref_pos + up_dir * (v - ref_pos).dot(up_dir)
\t\t\t\t\tanim.track_set_key_value(t_idx, k, fixed)
\t\t\tmodified = true

\treturn modified
`;

export const WEAPON_RIG_BUILDER_GD = `@tool
class_name ForgeArmWeaponRigBuilder
extends RefCounted

## Builds an automated weapon rig around any ForgeArm 3D .glb:
## - Muzzle Flash (GPUParticles3D + OmniLight3D + star flash mesh) at Socket_Muzzle
## - Shell Ejection Marker at Socket_Eject
## - ADS Sight Target at Socket_Optic_ADS
## - Procedural Spring Recoil & Toggleable Rig Script (WeaponRigController.gd)

const WEAPON_CONTROLLER_PATH := "res://forgearm_rigs/scripts/forgearm_weapon_rig.gd"


static func ensure_weapon_controller_script() -> Script:
\tvar abs_p := ProjectSettings.globalize_path(WEAPON_CONTROLLER_PATH)
\tDirAccess.make_dir_recursive_absolute(abs_p.get_base_dir())
\tvar f := FileAccess.open(abs_p, FileAccess.WRITE)
\tif f != null:
\t\tf.store_string(_get_weapon_controller_source())
\t\tf.close()
\tvar efs := EditorInterface.get_resource_filesystem()
\tif efs != null:
\t\tefs.update_file(WEAPON_CONTROLLER_PATH)
\tvar scr := ResourceLoader.load(WEAPON_CONTROLLER_PATH, "", ResourceLoader.CACHE_MODE_REPLACE) as Script
\tif scr != null and scr.resource_path != WEAPON_CONTROLLER_PATH:
\t\tscr.take_over_path(WEAPON_CONTROLLER_PATH)
\treturn scr


static func rig_weapon_instance(
\tscene_root: Node,
\tattach_node: Node3D,
\tweapon_inst: Node,
\tweapon_meta: Dictionary,
\tw_cfg: Dictionary
) -> Node3D:
\tvar pivot := Node3D.new()
\tpivot.name = "WeaponRigPivot"
\tattach_node.add_child(pivot)
\tpivot.owner = scene_root

\tvar w_node := weapon_inst
\tpivot.add_child(w_node)
\tw_node.owner = scene_root
\tpivot.transform = (w_node as Node3D).transform if w_node is Node3D else Transform3D.IDENTITY
\tif w_node is Node3D:
\t\t(w_node as Node3D).transform = Transform3D.IDENTITY

\tvar enable_rig := bool(w_cfg.get("enable_weapon_rig", true))
\tvar muzzle_flash_enabled := bool(w_cfg.get("muzzle_flash", true))
\tvar recoil_enabled := bool(w_cfg.get("recoil_enabled", true))
\tvar flash_color := Color.from_string(str(w_cfg.get("flash_color", "#ffb84d")), Color(1.0, 0.72, 0.30))
\tvar flash_energy := float(w_cfg.get("flash_energy", 4.5))
\tvar flash_duration := float(w_cfg.get("flash_duration", 0.055))

\tvar muzzle_anchor := _find_socket_or_fallback(w_node, "Socket_Muzzle", _extract_socket_pos(weapon_meta, "muzzle", Vector3(0.0, 0.03, -0.45)))
\tvar eject_anchor := _find_socket_or_fallback(w_node, "Socket_Eject", _extract_socket_pos(weapon_meta, "eject", Vector3(0.025, 0.04, -0.05)))
\tvar ads_anchor := _find_socket_or_fallback(w_node, "Socket_Optic_ADS", _extract_socket_pos(weapon_meta, "ads", Vector3(0.0, 0.11, -0.02)))

\t# Muzzle Flash FX hierarchy
\tvar fx_root := Node3D.new()
\tfx_root.name = "MuzzleFlashFX"
\tpivot.add_child(fx_root)
\tfx_root.owner = scene_root
\tfx_root.position = _relative_pos(w_node, muzzle_anchor)

\tvar light := OmniLight3D.new()
\tlight.name = "FlashLight"
\tlight.light_color = flash_color
\tlight.light_energy = 0.0
\tlight.omni_range = 4.2
\tlight.shadow_enabled = false
\tfx_root.add_child(light)
\tlight.owner = scene_root

\tvar sparks := GPUParticles3D.new()
\tsparks.name = "FlashParticles"
\tsparks.emitting = false
\tsparks.one_shot = true
\tsparks.explosiveness = 1.0
\tsparks.lifetime = 0.08
\tsparks.amount = 10
\tvar pmat := ParticleProcessMaterial.new()
\tpmat.direction = Vector3(0.0, 0.0, -1.0)
\tpmat.spread = 28.0
\tpmat.initial_velocity_min = 4.0
\tpmat.initial_velocity_max = 9.0
\tpmat.gravity = Vector3.ZERO
\tpmat.scale_min = 0.5
\tpmat.scale_max = 1.4
\tsparks.process_material = pmat
\tvar qmat := StandardMaterial3D.new()
\tqmat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
\tqmat.albedo_color = flash_color
\tqmat.emission_enabled = true
\tqmat.emission = flash_color
\tqmat.emission_energy_multiplier = 3.0
\tqmat.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
\tvar qmesh := QuadMesh.new()
\tqmesh.size = Vector2(0.045, 0.045)
\tqmesh.material = qmat
\tsparks.draw_pass_1 = qmesh
\tfx_root.add_child(sparks)
\tsparks.owner = scene_root

\tvar flash_star := MeshInstance3D.new()
\tflash_star.name = "FlashStar"
\tflash_star.visible = false
\tvar star_mesh := SphereMesh.new()
\tstar_mesh.radius = 0.032
\tstar_mesh.height = 0.09
\tstar_mesh.material = qmat
\tflash_star.mesh = star_mesh
\tflash_star.rotation_degrees = Vector3(90.0, 0.0, 0.0)
\tfx_root.add_child(flash_star)
\tflash_star.owner = scene_root

\tvar eject_m := Marker3D.new()
\teject_m.name = "ShellEjectPoint"
\tpivot.add_child(eject_m)
\teject_m.owner = scene_root
\teject_m.position = _relative_pos(w_node, eject_anchor)

\tvar ads_m := Marker3D.new()
\tads_m.name = "AdsCameraAnchor"
\tpivot.add_child(ads_m)
\tads_m.owner = scene_root
\tads_m.position = _relative_pos(w_node, ads_anchor)

\tvar w_script := ensure_weapon_controller_script()
\tif w_script != null:
\t\tpivot.set_script(w_script)
\t\tpivot.set("enable_weapon_rig", enable_rig)
\t\tpivot.set("muzzle_flash_enabled", muzzle_flash_enabled)
\t\tpivot.set("recoil_enabled", recoil_enabled)
\t\tpivot.set("flash_energy", flash_energy)
\t\tpivot.set("flash_duration", flash_duration)
\t\tpivot.set("recoil_kick_back", float(w_cfg.get("recoil_kick_back", 0.035)))
\t\tpivot.set("recoil_pitch_deg", float(w_cfg.get("recoil_pitch_deg", 3.6)))
\t\tpivot.set("recoil_roll_deg", float(w_cfg.get("recoil_roll_deg", 1.5)))
\t\tpivot.set("recoil_recovery", float(w_cfg.get("recoil_recovery", 14.0)))
\t\tpivot.set("fire_rate_rps", float(w_cfg.get("fire_rate_rps", 9.5)))
\t\tpivot.set("ads_fov", float(w_cfg.get("ads_fov", 52.0)))

\treturn pivot


static func _find_socket_or_fallback(root: Node, socket_name: String, fallback_pos: Vector3) -> Variant:
\tvar found := root.find_child(socket_name, true, false)
\tif found is Node3D:
\t\treturn found
\treturn fallback_pos


static func _relative_pos(weapon_root: Node, node_or_pos: Variant) -> Vector3:
\tif node_or_pos is Vector3:
\t\treturn node_or_pos as Vector3
\tif node_or_pos is Node3D:
\t\tvar n := node_or_pos as Node3D
\t\tvar acc := n.position
\t\tvar p := n.get_parent()
\t\twhile p != null and p != weapon_root:
\t\t\tif p is Node3D:
\t\t\t\tacc = (p as Node3D).transform * acc
\t\t\tp = p.get_parent()
\t\treturn acc
\treturn Vector3.ZERO


static func _extract_socket_pos(meta: Dictionary, key: String, def_v: Vector3) -> Vector3:
\tvar sockets: Variant = meta.get("sockets", null)
\tif sockets is Dictionary and (sockets as Dictionary).has(key):
\t\tvar entry: Variant = (sockets as Dictionary)[key]
\t\tif entry is Dictionary:
\t\t\tvar p: Variant = (entry as Dictionary).get("position", null)
\t\t\tif p is Array and (p as Array).size() >= 3:
\t\t\t\tvar a := p as Array
\t\t\t\treturn Vector3(float(a[0]), float(a[1]), float(a[2]))
\treturn def_v


static func _get_weapon_controller_source() -> String:
\treturn """extends Node3D

@export var enable_weapon_rig: bool = true
@export var muzzle_flash_enabled: bool = true
@export var recoil_enabled: bool = true
@export var sway_enabled: bool = true

@export_group("Muzzle Flash")
@export var flash_energy: float = 4.5
@export var flash_duration: float = 0.055

@export_group("Procedural Recoil & Sway")
@export var recoil_kick_back: float = 0.035
@export var recoil_pitch_deg: float = 3.6
@export var recoil_roll_deg: float = 1.5
@export var recoil_recovery: float = 14.0
@export var fire_rate_rps: float = 9.5
@export var ads_fov: float = 52.0

var _base_transform: Transform3D
var _recoil_offset: Vector3 = Vector3.ZERO
var _recoil_rot_deg: Vector3 = Vector3.ZERO
var _flash_timer: float = 0.0
var _fire_cooldown: float = 0.0
var _is_aiming: bool = false

@onready var _flash_light: OmniLight3D = get_node_or_null("MuzzleFlashFX/FlashLight")
@onready var _flash_particles: GPUParticles3D = get_node_or_null("MuzzleFlashFX/FlashParticles")
@onready var _flash_star: MeshInstance3D = get_node_or_null("MuzzleFlashFX/FlashStar")
@onready var _ads_anchor: Marker3D = get_node_or_null("AdsCameraAnchor")


func _ready() -> void:
\t_base_transform = transform


func _process(delta: float) -> void:
\t_fire_cooldown = maxf(0.0, _fire_cooldown - delta)

\tif _flash_timer > 0.0:
\t\t_flash_timer = maxf(0.0, _flash_timer - delta)
\t\tvar active := _flash_timer > 0.0 and enable_weapon_rig and muzzle_flash_enabled
\t\tif _flash_light != null:
\t\t\t_flash_light.light_energy = flash_energy * (_flash_timer / maxf(0.001, flash_duration)) if active else 0.0
\t\tif _flash_star != null:
\t\t\t_flash_star.visible = active

\tif not enable_weapon_rig:
\t\ttransform = _base_transform
\t\treturn

\tvar decay := minf(1.0, delta * recoil_recovery)
\t_recoil_offset = _recoil_offset.lerp(Vector3.ZERO, decay)
\t_recoil_rot_deg = _recoil_rot_deg.lerp(Vector3.ZERO, decay)

\tvar recoil_basis := Basis.from_euler(Vector3(
\t\tdeg_to_rad(_recoil_rot_deg.x),
\t\tdeg_to_rad(_recoil_rot_deg.y),
\t\tdeg_to_rad(_recoil_rot_deg.z)
\t))
\tvar dyn_basis := _base_transform.basis * recoil_basis
\tvar dyn_origin := _base_transform.origin + _base_transform.basis * _recoil_offset
\ttransform = Transform3D(dyn_basis, dyn_origin)


func can_fire() -> bool:
\treturn _fire_cooldown <= 0.0


func trigger_fire() -> bool:
\tif not can_fire():
\t\treturn false
\t_fire_cooldown = 1.0 / maxf(0.5, fire_rate_rps)
\tif not enable_weapon_rig:
\t\treturn true

\tif recoil_enabled:
\t\tvar ads_mult := 0.55 if _is_aiming else 1.0
\t\t_recoil_offset.z += recoil_kick_back * ads_mult
\t\t_recoil_rot_deg.x += recoil_pitch_deg * ads_mult
\t\t_recoil_rot_deg.z += randf_range(-recoil_roll_deg, recoil_roll_deg) * ads_mult

\tif muzzle_flash_enabled:
\t\t_flash_timer = flash_duration
\t\tif _flash_light != null:
\t\t\t_flash_light.light_energy = flash_energy
\t\tif _flash_star != null:
\t\t\t_flash_star.visible = true
\t\t\t_flash_star.rotate_z(randf() * TAU)
\t\tif _flash_particles != null:
\t\t\t_flash_particles.restart()
\t\t\t_flash_particles.emitting = true
\treturn true


func set_aiming(aiming: bool) -> void:
\t_is_aiming = aiming


func toggle_rig() -> bool:
\tenable_weapon_rig = not enable_weapon_rig
\treturn enable_weapon_rig


func get_ads_world_position() -> Vector3:
\tif _ads_anchor != null:
\t\treturn _ads_anchor.global_position
\treturn global_position
"""
`;

export const CAMERA_AND_CONTROLLER_BUILDER_GD = `@tool
class_name ForgeArmPlayerRigBuilder
extends RefCounted

## Builds the 5-mode Toggleable CameraRig + generates ForgeArmPlayerController.gd
## with decoupled Camera-to-Movement basis modes so forward movement never fights camera angles.

const PLAYER_CONTROLLER_PATH := "res://forgearm_rigs/scripts/forgearm_player_controller.gd"


static func ensure_player_controller_script() -> Script:
\tvar abs_p := ProjectSettings.globalize_path(PLAYER_CONTROLLER_PATH)
\tDirAccess.make_dir_recursive_absolute(abs_p.get_base_dir())
\tvar f := FileAccess.open(abs_p, FileAccess.WRITE)
\tif f != null:
\t\tf.store_string(_get_player_controller_source())
\t\tf.close()
\tvar efs := EditorInterface.get_resource_filesystem()
\tif efs != null:
\t\tefs.update_file(PLAYER_CONTROLLER_PATH)
\tvar scr := ResourceLoader.load(PLAYER_CONTROLLER_PATH, "", ResourceLoader.CACHE_MODE_REPLACE) as Script
\tif scr != null and scr.resource_path != PLAYER_CONTROLLER_PATH:
\t\tscr.take_over_path(PLAYER_CONTROLLER_PATH)
\treturn scr


static func build_camera_rig(
\tscene_root: Node3D,
\thead_height: float,
\tcam_cfg: Dictionary
) -> Node3D:
\tvar old_rig := scene_root.get_node_or_null("CameraRig")
\tif old_rig != null:
\t\tscene_root.remove_child(old_rig)
\t\told_rig.queue_free()

\tvar rig := Node3D.new()
\trig.name = "CameraRig"
\tscene_root.add_child(rig)
\trig.owner = scene_root

\tvar yaw_pivot := Node3D.new()
\tyaw_pivot.name = "YawPivot"
\tyaw_pivot.position = Vector3(0.0, clampf(head_height * 0.88, 0.9, 1.85), 0.0)
\trig.add_child(yaw_pivot)
\tyaw_pivot.owner = scene_root

\tvar pitch_pivot := Node3D.new()
\tpitch_pivot.name = "PitchPivot"
\tyaw_pivot.add_child(pitch_pivot)
\tpitch_pivot.owner = scene_root

\tvar enabled_list: Array = cam_cfg.get("enabled_cameras", ["tps_shoulder", "tps_orbit", "fps"])

\t# 1. Over-Shoulder TPS SpringArm + Camera3D
\tif enabled_list.has("tps_shoulder"):
\t\tvar sa_sh := SpringArm3D.new()
\t\tsa_sh.name = "ShoulderSpringArm"
\t\tsa_sh.spring_length = float(cam_cfg.get("shoulder_dist", 2.1))
\t\tsa_sh.position = Vector3(float(cam_cfg.get("shoulder_offset_x", 0.48)), 0.14, 0.0)
\t\tpitch_pivot.add_child(sa_sh)
\t\tsa_sh.owner = scene_root
\t\tvar c_sh := Camera3D.new()
\t\tc_sh.name = "CamShoulderTPS"
\t\tc_sh.fov = float(cam_cfg.get("base_fov", 70.0))
\t\tsa_sh.add_child(c_sh)
\t\tc_sh.owner = scene_root

\t# 2. Free-Orbit TPS SpringArm + Camera3D
\tif enabled_list.has("tps_orbit"):
\t\tvar sa_orb := SpringArm3D.new()
\t\tsa_orb.name = "OrbitSpringArm"
\t\tsa_orb.spring_length = float(cam_cfg.get("orbit_dist", 3.6))
\t\tsa_orb.position = Vector3(0.0, 0.28, 0.0)
\t\tpitch_pivot.add_child(sa_orb)
\t\tsa_orb.owner = scene_root
\t\tvar c_orb := Camera3D.new()
\t\tc_orb.name = "CamOrbitTPS"
\t\tc_orb.fov = float(cam_cfg.get("base_fov", 70.0))
\t\tsa_orb.add_child(c_orb)
\t\tc_orb.owner = scene_root

\t# 3. First-Person (FPS) Camera3D
\tif enabled_list.has("fps"):
\t\tvar c_fps := Camera3D.new()
\t\tc_fps.name = "CamFPS"
\t\tc_fps.position = Vector3(0.0, 0.10, -0.18)
\t\tc_fps.near = 0.04
\t\tc_fps.fov = float(cam_cfg.get("fps_fov", 78.0))
\t\tpitch_pivot.add_child(c_fps)
\t\tc_fps.owner = scene_root

\t# 4. Top-Down / Isometric Tactical Camera3D
\tif enabled_list.has("top_down"):
\t\tvar c_top := Camera3D.new()
\t\tc_top.name = "CamTopDown"
\t\tc_top.position = Vector3(0.0, float(cam_cfg.get("topdown_height", 9.5)), float(cam_cfg.get("topdown_back", 6.0)))
\t\tc_top.rotation_degrees = Vector3(-56.0, 0.0, 0.0)
\t\tc_top.fov = 52.0
\t\trig.add_child(c_top)
\t\tc_top.owner = scene_root

\t# 5. Fixed Follow Chase Camera3D
\tif enabled_list.has("chase_fixed"):
\t\tvar sa_ch := SpringArm3D.new()
\t\tsa_ch.name = "ChaseSpringArm"
\t\tsa_ch.spring_length = 2.8
\t\tsa_ch.position = Vector3(0.0, 1.55, 0.0)
\t\trig.add_child(sa_ch)
\t\tsa_ch.owner = scene_root
\t\tvar c_ch := Camera3D.new()
\t\tc_ch.name = "CamChaseFixed"
\t\tc_ch.rotation_degrees = Vector3(-12.0, 0.0, 0.0)
\t\tsa_ch.add_child(c_ch)
\t\tc_ch.owner = scene_root

\treturn rig


static func _get_player_controller_source() -> String:
\treturn """extends CharacterBody3D

@export_group("Locomotion")
@export var walk_speed: float = 2.6
@export var run_speed: float = 5.2
@export var sprint_speed: float = 7.4
@export var crouch_speed: float = 2.0
@export var jump_velocity: float = 5.2
@export var gravity_scale: float = 1.0
@export var turn_speed: float = 12.0
@export var anim_blend_smooth: float = 10.0

@export_group("Camera & Movement Coupling")
@export_enum("camera_planar", "camera_strafe", "movement_facing", "character_local") var movement_basis_mode: String = "camera_planar"
@export_enum("follow_camera_aim", "free_run_aim_override", "follow_movement", "cursor_aim", "tank_local") var facing_mode: String = "free_run_aim_override"
@export var face_aim_on_fire: bool = true
@export var enabled_cameras: Array[String] = ["tps_shoulder", "tps_orbit", "fps"]
@export var default_camera_mode: String = "tps_shoulder"
@export var mouse_sensitivity: float = 0.0024
@export var shoulder_offset_x: float = 0.48
@export var shoulder_dist: float = 2.1
@export var shoulder_ads_dist: float = 1.35
@export var base_fov: float = 70.0
@export var ads_fov: float = 52.0

@export_group("AAA Aim Offset & Turn-In-Place")
@export var enable_aim_offset: bool = true
@export var enable_turn_in_place: bool = true
@export var turn_in_place_deadzone_deg: float = 48.0
@export var max_aim_yaw_deg: float = 65.0
@export var max_aim_pitch_deg: float = 60.0

@export_group("Rig & Weapon State")
@export var has_reload_anim: bool = false
@export var has_fire_anim: bool = false
@export var has_turn_left_anim: bool = false
@export var has_turn_right_anim: bool = false
@export var visual_root_path: NodePath = NodePath("VisualRoot")
@export var anim_tree_path: NodePath = NodePath("AnimationTree")
@export var grip_modifier_path: NodePath = NodePath("")
@export var weapon_rig_path: NodePath = NodePath("")

var _cam_idx: int = 0
var _shoulder_side: float = 1.0
var _yaw: float = 0.0
var _pitch: float = -0.15
var _blend_pos: Vector2 = Vector2.ZERO
var _is_crouching: bool = false
var _is_aiming: bool = false
var _fire_face_timer: float = 0.0
var _reload_timer: float = 0.0
var _was_on_floor: bool = true
var _turn_in_place_dir: int = 0
var _aim_yaw_cur_deg: float = 0.0
var _aim_pitch_cur_deg: float = 0.0

@onready var _visual_root: Node3D = get_node_or_null(visual_root_path) as Node3D
@onready var _anim_tree: AnimationTree = get_node_or_null(anim_tree_path) as AnimationTree
@onready var _grip_modifier: Node = get_node_or_null(grip_modifier_path)
@onready var _weapon_rig: Node = get_node_or_null(weapon_rig_path)
@onready var _yaw_pivot: Node3D = get_node_or_null("CameraRig/YawPivot") as Node3D
@onready var _pitch_pivot: Node3D = get_node_or_null("CameraRig/YawPivot/PitchPivot") as Node3D


func _ready() -> void:
\tif _anim_tree != null:
\t\t_anim_tree.active = true
\t_cam_idx = maxi(0, enabled_cameras.find(default_camera_mode))
\t_activate_current_camera()


func _unhandled_input(event: InputEvent) -> void:
\tvar active_cam := _current_camera_id()
\tvar uses_cursor := facing_mode == "cursor_aim" or active_cam == "top_down"

\tif event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
\t\tvar mm := event as InputEventMouseMotion
\t\t_yaw -= mm.relative.x * mouse_sensitivity
\t\t_pitch = clampf(_pitch - mm.relative.y * mouse_sensitivity, deg_to_rad(-72.0), deg_to_rad(72.0))
\t\tif _yaw_pivot != null:
\t\t\t_yaw_pivot.rotation.y = _yaw
\t\tif _pitch_pivot != null:
\t\t\t_pitch_pivot.rotation.x = _pitch

\tif not uses_cursor and event is InputEventMouseButton and (event as InputEventMouseButton).pressed:
\t\tif Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
\t\t\tInput.mouse_mode = Input.MOUSE_MODE_CAPTURED

\tif event.is_action_pressed("ui_cancel"):
\t\tInput.mouse_mode = Input.MOUSE_MODE_VISIBLE if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED else Input.MOUSE_MODE_CAPTURED

\tif InputMap.has_action("camera_next") and event.is_action_pressed("camera_next") and not enabled_cameras.is_empty():
\t\t_cam_idx = (_cam_idx + 1) % enabled_cameras.size()
\t\t_activate_current_camera()

\tif InputMap.has_action("camera_toggle_shoulder") and event.is_action_pressed("camera_toggle_shoulder"):
\t\t_shoulder_side *= -1.0

\tif InputMap.has_action("toggle_weapon_rig") and event.is_action_pressed("toggle_weapon_rig") and _weapon_rig != null:
\t\tif _weapon_rig.has_method("toggle_rig"):
\t\t\t_weapon_rig.call("toggle_rig")


func _physics_process(delta: float) -> void:
\tvar gravity: float = ProjectSettings.get_setting("physics/3d/default_gravity", 9.8) * gravity_scale
\tif not is_on_floor():
\t\tvelocity.y -= gravity * delta

\t_is_aiming = InputMap.has_action("aim") and Input.is_action_pressed("aim")
\tif _fire_face_timer > 0.0:
\t\t_fire_face_timer = maxf(0.0, _fire_face_timer - delta)
\tif InputMap.has_action("crouch") and Input.is_action_just_pressed("crouch"):
\t\t_is_crouching = not _is_crouching
\tif InputMap.has_action("jump") and Input.is_action_just_pressed("jump") and is_on_floor():
\t\t_is_crouching = false
\t\tvelocity.y = jump_velocity

\tvar in_vec := _read_move_input()
\tvar sprinting := (InputMap.has_action("sprint") and Input.is_action_pressed("sprint")) and not _is_aiming and not _is_crouching and in_vec.y > 0.1
\tvar target_speed := crouch_speed if _is_crouching else (sprint_speed if sprinting else (walk_speed if _is_aiming else run_speed))

\t# Compute decoupled movement world direction
\tvar basis_ref: Basis = _resolve_movement_basis()
\tvar fwd_world := (-basis_ref.z * Vector3(1, 0, 1)).normalized()
\tvar right_world := (basis_ref.x * Vector3(1, 0, 1)).normalized()
\tif fwd_world.length_squared() < 0.001:
\t\tfwd_world = Vector3(0, 0, -1)
\t\tright_world = Vector3(1, 0, 0)

\tvar move_dir := Vector3.ZERO
\tif facing_mode == "tank_local" or movement_basis_mode == "character_local":
\t\tif _visual_root != null and absf(in_vec.x) > 0.01:
\t\t\t_visual_root.rotation.y -= in_vec.x * clampf(turn_speed * 0.25, 1.5, 4.5) * delta
\t\tmove_dir = fwd_world * in_vec.y
\telse:
\t\tmove_dir = (right_world * in_vec.x + fwd_world * in_vec.y)
\t\tif move_dir.length_squared() > 1.0:
\t\t\tmove_dir = move_dir.normalized()

\tvelocity.x = move_toward(velocity.x, move_dir.x * target_speed, target_speed * delta * 10.0)
\tvelocity.z = move_toward(velocity.z, move_dir.z * target_speed, target_speed * delta * 10.0)
\tmove_and_slide()

\t# Smooth AAA character facing, Turn-In-Place deadzone & Upper-Body Aim Offset
\tvar horiz_speed := Vector2(velocity.x, velocity.z).length()
\tvar is_moving := move_dir.length_squared() > 0.01 or horiz_speed > 0.35
\tvar active_cam := _current_camera_id()
\tvar aiming_or_firing := _is_aiming or (face_aim_on_fire and _fire_face_timer > 0.0)
\tvar tracks_aim := (
\t\tactive_cam == "fps"
\t\tor facing_mode == "follow_camera_aim"
\t\tor facing_mode == "cursor_aim"
\t\tor movement_basis_mode == "camera_strafe"
\t\tor aiming_or_firing
\t)
\tvar aim_target_yaw := _yaw

\tif _visual_root != null:
\t\tvar desired_yaw := _visual_root.rotation.y
\t\tif active_cam == "fps":
\t\t\tdesired_yaw = _yaw
\t\t\taim_target_yaw = _yaw
\t\telif facing_mode == "cursor_aim":
\t\t\tvar cur_yaw: Variant = _compute_cursor_aim_yaw()
\t\t\tif cur_yaw != null:
\t\t\t\tdesired_yaw = float(cur_yaw)
\t\t\t\taim_target_yaw = desired_yaw
\t\t\telif move_dir.length_squared() > 0.01:
\t\t\t\tdesired_yaw = atan2(-move_dir.x, -move_dir.z)
\t\t\t\taim_target_yaw = desired_yaw
\t\telif facing_mode == "follow_camera_aim" or movement_basis_mode == "camera_strafe":
\t\t\tdesired_yaw = _yaw
\t\t\taim_target_yaw = _yaw
\t\telif facing_mode == "free_run_aim_override" or facing_mode == "follow_movement" or movement_basis_mode == "movement_facing":
\t\t\tif aiming_or_firing:
\t\t\t\tdesired_yaw = _yaw
\t\t\t\taim_target_yaw = _yaw
\t\t\telif move_dir.length_squared() > 0.01:
\t\t\t\tdesired_yaw = atan2(-move_dir.x, -move_dir.z)

\t\tvar can_turn_in_place := (
\t\t\tenable_turn_in_place
\t\t\tand not is_moving
\t\t\tand tracks_aim
\t\t\tand facing_mode != "tank_local"
\t\t\tand active_cam != "fps"
\t\t)
\t\tif can_turn_in_place:
\t\t\tvar yaw_diff := wrapf(desired_yaw - _visual_root.rotation.y, -PI, PI)
\t\t\tvar dz_rad := deg_to_rad(clampf(turn_in_place_deadzone_deg, 15.0, 85.0))
\t\t\tvar hard_limit_rad := deg_to_rad(clampf(max_aim_yaw_deg + 8.0, 35.0, 85.0))
\t\t\tif _turn_in_place_dir == 0 and absf(yaw_diff) > dz_rad:
\t\t\t\t_turn_in_place_dir = 1 if yaw_diff > 0.0 else -1
\t\t\tif _turn_in_place_dir != 0:
\t\t\t\tvar pivot_rate := clampf(turn_speed * 0.65, 5.5, 11.0)
\t\t\t\t_visual_root.rotation.y = lerp_angle(_visual_root.rotation.y, desired_yaw, minf(1.0, delta * pivot_rate))
\t\t\t\tvar rem_diff := wrapf(desired_yaw - _visual_root.rotation.y, -PI, PI)
\t\t\t\tif absf(rem_diff) < deg_to_rad(4.0):
\t\t\t\t\t_turn_in_place_dir = 0
\t\t\t# Prevent mouse flicks from twisting torso past anatomical max
\t\t\tvar post_diff := wrapf(desired_yaw - _visual_root.rotation.y, -PI, PI)
\t\t\tif absf(post_diff) > hard_limit_rad:
\t\t\t\t_visual_root.rotation.y = desired_yaw - signf(post_diff) * hard_limit_rad
\t\telse:
\t\t\t_turn_in_place_dir = 0
\t\t\t_visual_root.rotation.y = lerp_angle(_visual_root.rotation.y, desired_yaw, minf(1.0, delta * turn_speed))

\t_update_aim_offset_modifier(delta, tracks_aim, aim_target_yaw, aiming_or_firing, sprinting)
\t_handle_combat_actions(delta)
\t_update_camera_rig(delta)
\t_update_animations(delta, move_dir, sprinting)


func _update_aim_offset_modifier(delta: float, tracks_aim: bool, aim_target_yaw: float, aiming_or_firing: bool, sprinting: bool) -> void:
\tvar target_yaw_deg := 0.0
\tvar target_pitch_deg := 0.0
\tif enable_aim_offset:
\t\tvar cam_pitch_deg := rad_to_deg(_pitch)
\t\tif tracks_aim and _visual_root != null:
\t\t\tvar rel_yaw := wrapf(aim_target_yaw - _visual_root.rotation.y, -PI, PI)
\t\t\ttarget_yaw_deg = clampf(rad_to_deg(rel_yaw), -max_aim_yaw_deg, max_aim_yaw_deg)
\t\t\ttarget_pitch_deg = clampf(cam_pitch_deg, -max_aim_pitch_deg, max_aim_pitch_deg)
\t\telse:
\t\t\t# Keep hip-fire weapon mostly level instead of pointing wildly at sky/ground
\t\t\ttarget_yaw_deg = 0.0
\t\t\ttarget_pitch_deg = clampf(cam_pitch_deg * 0.25, -14.0, 14.0)

\t_aim_yaw_cur_deg = lerpf(_aim_yaw_cur_deg, target_yaw_deg, minf(1.0, delta * 18.0))
\t_aim_pitch_cur_deg = lerpf(_aim_pitch_cur_deg, target_pitch_deg, minf(1.0, delta * 18.0))
\tif _grip_modifier != null:
\t\t_grip_modifier.set("aim_offset_enabled", enable_aim_offset)
\t\t_grip_modifier.set("aim_yaw_deg", _aim_yaw_cur_deg)
\t\t_grip_modifier.set("aim_pitch_deg", _aim_pitch_cur_deg)
\t\t_grip_modifier.set("is_aiming", aiming_or_firing)
\t\t_grip_modifier.set("is_sprinting", sprinting)


func _compute_cursor_aim_yaw() -> Variant:
\tvar cam := get_viewport().get_camera_3d()
\tif cam == null:
\t\treturn null
\tvar mpos := get_viewport().get_mouse_position()
\tvar ray_orig := cam.project_ray_origin(mpos)
\tvar ray_dir := cam.project_ray_normal(mpos)
\tvar ground := Plane(Vector3.UP, global_position.y + 1.0)
\tvar hit: Variant = ground.intersects_ray(ray_orig, ray_dir)
\tif hit is Vector3:
\t\tvar diff := (hit as Vector3) - global_position
\t\tdiff.y = 0.0
\t\tif diff.length_squared() > 0.002:
\t\t\treturn atan2(-diff.x, -diff.z)
\treturn null


func _read_move_input() -> Vector2:
\tvar x := 0.0
\tvar y := 0.0
\tif InputMap.has_action("move_right") and Input.is_action_pressed("move_right"): x += 1.0
\tif InputMap.has_action("move_left") and Input.is_action_pressed("move_left"): x -= 1.0
\tif InputMap.has_action("move_forward") and Input.is_action_pressed("move_forward"): y += 1.0
\tif InputMap.has_action("move_backward") and Input.is_action_pressed("move_backward"): y -= 1.0
\treturn Vector2(x, y)


func _resolve_movement_basis() -> Basis:
\tvar cam_id := _current_camera_id()
\tif facing_mode == "tank_local" or (movement_basis_mode == "character_local" and _visual_root != null):
\t\tif _visual_root != null:
\t\t\treturn _visual_root.global_transform.basis
\tif cam_id == "top_down" or cam_id == "chase_fixed":
\t\tvar cam := get_viewport().get_camera_3d()
\t\tif cam != null:
\t\t\treturn cam.global_transform.basis
\tif _yaw_pivot != null:
\t\treturn _yaw_pivot.global_transform.basis
\treturn global_transform.basis


func _handle_combat_actions(delta: float) -> void:
\tif _weapon_rig != null and _weapon_rig.has_method("set_aiming"):
\t\t_weapon_rig.call("set_aiming", _is_aiming)

\tif InputMap.has_action("fire") and Input.is_action_pressed("fire") and _reload_timer <= 0.0:
\t\t_fire_face_timer = 0.35
\t\tvar fired := true
\t\tif _weapon_rig != null and _weapon_rig.has_method("trigger_fire"):
\t\t\tfired = bool(_weapon_rig.call("trigger_fire"))
\t\tif fired and has_fire_anim and _anim_tree != null:
\t\t\t_anim_tree.set("parameters/FireShot/request", AnimationNodeOneShot.ONE_SHOT_REQUEST_FIRE)

\tif InputMap.has_action("reload") and Input.is_action_just_pressed("reload") and _reload_timer <= 0.0:
\t\t_reload_timer = 1.6
\t\tif has_reload_anim and _anim_tree != null:
\t\t\t_anim_tree.set("parameters/ReloadShot/request", AnimationNodeOneShot.ONE_SHOT_REQUEST_FIRE)

\tif _reload_timer > 0.0:
\t\t_reload_timer = maxf(0.0, _reload_timer - delta)
\tif _grip_modifier != null:
\t\tvar target_blend := 0.0 if _reload_timer > 0.1 else 1.0
\t\tvar curr_b := float(_grip_modifier.get("grip_blend"))
\t\t_grip_modifier.set("grip_blend", move_toward(curr_b, target_blend, delta * 8.0))


func _update_camera_rig(delta: float) -> void:
\tvar sa_sh := get_node_or_null("CameraRig/YawPivot/PitchPivot/ShoulderSpringArm") as SpringArm3D
\tif sa_sh != null:
\t\tvar target_x := shoulder_offset_x * _shoulder_side
\t\tvar target_len := shoulder_ads_dist if _is_aiming else shoulder_dist
\t\tsa_sh.position.x = lerpf(sa_sh.position.x, target_x, minf(1.0, delta * 12.0))
\t\tsa_sh.spring_length = lerpf(sa_sh.spring_length, target_len, minf(1.0, delta * 12.0))

\tvar cam := get_viewport().get_camera_3d()
\tif cam != null:
\t\tvar goal_fov := ads_fov if _is_aiming else base_fov
\t\tcam.fov = lerpf(cam.fov, goal_fov, minf(1.0, delta * 12.0))


func _update_animations(delta: float, move_dir: Vector3, sprinting: bool) -> void:
\tif _anim_tree == null:
\t\treturn
\tvar playback: AnimationNodeStateMachinePlayback = _anim_tree.get("parameters/Locomotion/playback")
\tif playback != null:
\t\tvar floored := is_on_floor()
\t\tif not floored:
\t\t\tplayback.travel("JumpLoop")
\t\telif not _was_on_floor and floored:
\t\t\tplayback.travel("Grounded")
\t\telif _is_crouching:
\t\t\tplayback.travel("Crouch")
\t\telif _turn_in_place_dir > 0 and has_turn_left_anim:
\t\t\tplayback.travel("TurnLeft")
\t\telif _turn_in_place_dir < 0 and has_turn_right_anim:
\t\t\tplayback.travel("TurnRight")
\t\telse:
\t\t\tplayback.travel("Grounded")
\t\t_was_on_floor = floored

\tvar local_vec := Vector2.ZERO
\tif _visual_root != null and move_dir.length_squared() > 0.001:
\t\tvar vf := (-_visual_root.global_transform.basis.z * Vector3(1, 0, 1)).normalized()
\t\tvar vr := (_visual_root.global_transform.basis.x * Vector3(1, 0, 1)).normalized()
\t\tvar scale_y := 2.0 if sprinting else (0.5 if _is_aiming else 1.0)
\t\tlocal_vec = Vector2(move_dir.dot(vr), move_dir.dot(vf) * scale_y)
\telif _turn_in_place_dir != 0 and not (has_turn_left_anim and _turn_in_place_dir > 0) and not (has_turn_right_anim and _turn_in_place_dir < 0):
\t\t# Subtle procedural step cadence during Turn-In-Place when no dedicated Turn clip is mapped
\t\tlocal_vec = Vector2(-0.26 * float(_turn_in_place_dir), 0.06)

\t_blend_pos = _blend_pos.lerp(local_vec, minf(1.0, delta * anim_blend_smooth))
\t_anim_tree.set("parameters/Locomotion/Grounded/blend_position", _blend_pos)
\t_anim_tree.set("parameters/Locomotion/Crouch/blend_position", _blend_pos.clamp(Vector2(-1, -1), Vector2(1, 1)))


func _current_camera_id() -> String:
\tif enabled_cameras.is_empty():
\t\treturn "tps_shoulder"
\treturn enabled_cameras[_cam_idx % enabled_cameras.size()]


func _activate_current_camera() -> void:
\tvar id := _current_camera_id()
\tvar map := {
\t\t"tps_shoulder": "CameraRig/YawPivot/PitchPivot/ShoulderSpringArm/CamShoulderTPS",
\t\t"tps_orbit": "CameraRig/YawPivot/PitchPivot/OrbitSpringArm/CamOrbitTPS",
\t\t"fps": "CameraRig/YawPivot/PitchPivot/CamFPS",
\t\t"top_down": "CameraRig/CamTopDown",
\t\t"chase_fixed": "CameraRig/ChaseSpringArm/CamChaseFixed",
\t}
\tfor k in map.keys():
\t\tvar c := get_node_or_null(map[k]) as Camera3D
\t\tif c != null:
\t\t\tc.current = (k == id)
\tvar uses_cursor := facing_mode == "cursor_aim" or id == "top_down"
\tInput.mouse_mode = Input.MOUSE_MODE_VISIBLE if uses_cursor else Input.MOUSE_MODE_CAPTURED
"""
`;
