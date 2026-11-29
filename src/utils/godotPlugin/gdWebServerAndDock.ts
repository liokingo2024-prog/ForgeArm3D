export const WEB_SERVER_GD = `@tool
class_name ForgeArmWebServer
extends Node

## Embedded local HTTP/1.1 Web Server inside Godot 4.7 EditorPlugin.
## Hosts web_ui.html and exposes JSON + binary endpoints for Mixamo GLB merging,
## AnimationTree rigging, Weapon FX rigging, Multi-Camera generation, and InputMap setup.

const DEFAULT_PORT := 8085
const CANDIDATE_PORTS: Array[int] = [8085, 8888, 8008, 8080, 8000, 5000, 9005, 4200, 3000, 47250, 47251, 7474]
const WEB_UI_PATH := "res://addons/forgearm_auto_grip/web_ui.html"
const GRIP_MODIFIER_ADDON_PATH := "res://addons/forgearm_auto_grip/forgearm_grip_modifier.gd"
const GRIP_MODIFIER_RUNTIME_PATH := "res://forgearm_rigs/scripts/forgearm_grip_modifier.gd"

var _server: TCPServer = null
var _server_v6: TCPServer = null
var _port: int = DEFAULT_PORT
var _hosting: bool = false
var _clients: Array[Dictionary] = []
var _last_scan_msec: int = 0


func is_hosting() -> bool:
\treturn _hosting


func get_port() -> int:
\treturn _port


func get_url() -> String:
\treturn "http://127.0.0.1:%d" % _port


func get_alt_urls() -> PackedStringArray:
\tvar urls := PackedStringArray(["http://localhost:%d" % _port])
\tvar has_crostini := false
\tfor ip in IP.get_local_addresses():
\t\tif ip.contains(".") and not ip.begins_with("127.") and not ip.begins_with("169.254."):
\t\t\turls.append("http://%s:%d" % [ip, _port])
\t\t\tif ip.begins_with("100.115."):
\t\t\t\thas_crostini = true
\t\t\tbreak
\tif has_crostini:
\t\turls.append("http://penguin.linux.test:%d" % _port)
\treturn urls


func start_hosting() -> Dictionary:
\tif _hosting and _server != null and _server.is_listening():
\t\treturn {"ok": true, "url": get_url(), "port": _port}

\tstop_hosting()
\t_server = TCPServer.new()
\tfor candidate in CANDIDATE_PORTS:
\t\tvar ok := _server.listen(candidate, "0.0.0.0") == OK
\t\tif not ok:
\t\t\tok = _server.listen(candidate, "127.0.0.1") == OK
\t\tif not ok:
\t\t\tok = _server.listen(candidate, "*") == OK
\t\tif ok:
\t\t\t_port = candidate
\t\t\t_hosting = true
\t\t\t_server_v6 = TCPServer.new()
\t\t\tif _server_v6.listen(candidate, "::1") != OK:
\t\t\t\t_server_v6 = null
\t\t\tprint("[ForgeArm Studio] Web UI live -> %s (%s)" % [get_url(), ", ".join(get_alt_urls())])
\t\t\treturn {"ok": true, "url": get_url(), "port": _port}

\t_server = null
\t_server_v6 = null
\t_hosting = false
\treturn {"ok": false, "error": "Could not bind any port in candidate list"}


func stop_hosting() -> void:
\tfor c in _clients:
\t\tvar peer := c.get("peer", null) as StreamPeerTCP
\t\tif peer != null:
\t\t\tpeer.disconnect_from_host()
\t_clients.clear()
\tif _server != null:
\t\t_server.stop()
\t\t_server = null
\tif _server_v6 != null:
\t\t_server_v6.stop()
\t\t_server_v6 = null
\t_hosting = false


func _process(_delta: float) -> void:
\tif not _hosting or _server == null:
\t\treturn

\t_accept_from(_server)
\tif _server_v6 != null:
\t\t_accept_from(_server_v6)

\tvar now_ms := Time.get_ticks_msec()
\tvar i := _clients.size() - 1
\twhile i >= 0:
\t\tvar client: Dictionary = _clients[i]
\t\tvar peer := client["peer"] as StreamPeerTCP
\t\tpeer.poll()
\t\tvar st := peer.get_status()
\t\tvar is_async := bool(client.get("async_pending", false))
\t\tvar age_ms := now_ms - int(client.get("created_ms", now_ms))
\t\tvar max_age := 180000 if is_async else 120000

\t\tif st == StreamPeerTCP.STATUS_ERROR or st == StreamPeerTCP.STATUS_NONE or age_ms > max_age:
\t\t\tpeer.disconnect_from_host()
\t\t\t_clients.remove_at(i)
\t\t\ti -= 1
\t\t\tcontinue

\t\tif not bool(client["handled"]):
\t\t\tvar rx := client["rx"] as PackedByteArray
\t\t\tvar reads := 0
\t\t\twhile reads < 32:
\t\t\t\tvar avail := peer.get_available_bytes()
\t\t\t\tif avail <= 0:
\t\t\t\t\tbreak
\t\t\t\tvar got := peer.get_partial_data(avail)
\t\t\t\tif int(got[0]) == OK and got[1] is PackedByteArray and not (got[1] as PackedByteArray).is_empty():
\t\t\t\t\trx.append_array(got[1] as PackedByteArray)
\t\t\t\t\tclient["created_ms"] = now_ms
\t\t\t\t\treads += 1
\t\t\t\telse:
\t\t\t\t\tbreak
\t\t\tclient["rx"] = rx

\t\t\tvar buf := rx
\t\t\tif int(client["header_end"]) < 0:
\t\t\t\tvar h_end := _find_header_end(buf)
\t\t\t\tif h_end >= 0:
\t\t\t\t\tclient["header_end"] = h_end
\t\t\t\t\tclient["content_length"] = _parse_content_length(buf.slice(0, h_end))

\t\t\tvar header_end := int(client["header_end"])
\t\t\tvar content_len := int(client["content_length"])
\t\t\tif header_end >= 0 and buf.size() >= header_end + content_len:
\t\t\t\tvar req := _parse_http_request(buf, header_end, content_len)
\t\t\t\tclient["handled"] = true
\t\t\t\tclient["rx"] = PackedByteArray()
\t\t\t\t_dispatch_request(peer, client, req)

\t\tif bool(client["handled"]) and not bool(client.get("async_pending", false)):
\t\t\tvar tx := client["tx"] as PackedByteArray
\t\t\tvar off := int(client["tx_offset"])
\t\t\tvar writes := 0
\t\t\tvar tx_failed := false
\t\t\twhile off < tx.size() and writes < 8:
\t\t\t\tvar chunk := tx.slice(off, mini(tx.size(), off + 65536))
\t\t\t\tvar sent := peer.put_partial_data(chunk)
\t\t\t\tif int(sent[0]) == OK:
\t\t\t\t\tvar n_sent := int(sent[1])
\t\t\t\t\toff += n_sent
\t\t\t\t\tclient["tx_offset"] = off
\t\t\t\t\twrites += 1
\t\t\t\t\tif n_sent <= 0:
\t\t\t\t\t\tbreak
\t\t\t\telse:
\t\t\t\t\ttx_failed = true
\t\t\t\t\tbreak
\t\t\tif tx_failed:
\t\t\t\tpeer.disconnect_from_host()
\t\t\t\t_clients.remove_at(i)
\t\t\t\ti -= 1
\t\t\t\tcontinue
\t\t\tif int(client["tx_offset"]) >= tx.size():
\t\t\t\tpeer.disconnect_from_host()
\t\t\t\t_clients.remove_at(i)

\t\ti -= 1


func _accept_from(srv: TCPServer) -> void:
\twhile srv != null and srv.is_connection_available():
\t\tvar peer := srv.take_connection()
\t\tif peer != null:
\t\t\tpeer.set_no_delay(true)
\t\t\t_clients.append({
\t\t\t\t"peer": peer,
\t\t\t\t"rx": PackedByteArray(),
\t\t\t\t"tx": PackedByteArray(),
\t\t\t\t"tx_offset": 0,
\t\t\t\t"handled": false,
\t\t\t\t"async_pending": false,
\t\t\t\t"header_end": -1,
\t\t\t\t"content_length": 0,
\t\t\t\t"created_ms": Time.get_ticks_msec(),
\t\t\t})


func _dispatch_request(peer: StreamPeerTCP, client: Dictionary, req: Dictionary) -> void:
\tvar method := str(req.get("method", "GET")).to_upper()
\tvar path := str(req.get("path", "/"))
\tvar query := req.get("query", {}) as Dictionary
\tvar body := req.get("body", PackedByteArray()) as PackedByteArray

\tif method == "OPTIONS":
\t\t_send_response(peer, 204, "text/plain", PackedByteArray())
\t\treturn

\tif method == "GET" and path == "/favicon.ico":
\t\t_send_response(peer, 204, "image/x-icon", PackedByteArray())
\t\treturn

\tif method == "GET" and (path == "/" or path == "/index.html"):
\t\tvar ui_res_path := WEB_UI_PATH
\t\tvar script_obj := get_script() as Script
\t\tif script_obj != null and not script_obj.resource_path.is_empty():
\t\t\tvar sibling_ui := script_obj.resource_path.get_base_dir().path_join("web_ui.html")
\t\t\tif FileAccess.file_exists(sibling_ui):
\t\t\t\tui_res_path = sibling_ui
\t\tvar html := ""
\t\tif FileAccess.file_exists(ui_res_path):
\t\t\thtml = FileAccess.get_file_as_string(ui_res_path)
\t\telse:
\t\t\tvar abs_ui := ProjectSettings.globalize_path(ui_res_path)
\t\t\thtml = FileAccess.get_file_as_string(abs_ui) if FileAccess.file_exists(abs_ui) else "<h1>ForgeArm Studio UI not found</h1>"
\t\t_send_response(peer, 200, "text/html; charset=utf-8", html.to_utf8_buffer())
\t\treturn

\tif method == "GET" and path == "/api/state":
\t\t_send_json(peer, 200, {
\t\t\t"ok": true,
\t\t\t"port": _port,
\t\t\t"project_files": _scan_project_files(),
\t\t\t"default_inputs": ForgeArmInputMapBuilder.get_preset_bindings("tactical_shooter"),
\t\t})
\t\treturn

\tif method == "GET" and path == "/api/input-preset":
\t\tvar preset_id := str(query.get("id", "tactical_shooter"))
\t\t_send_json(peer, 200, {
\t\t\t"ok": true,
\t\t\t"preset": preset_id,
\t\t\t"bindings": ForgeArmInputMapBuilder.get_preset_bindings(preset_id),
\t\t})
\t\treturn

\tif method == "POST" and path == "/api/upload":
\t\t_handle_upload(peer, query, body)
\t\treturn

\tif method == "POST" and path == "/api/inspect-character":
\t\tvar data := _parse_json_body(body)
\t\t_handle_inspect_character(peer, str(data.get("path", "")))
\t\treturn

\tif method == "POST" and path == "/api/inspect-weapon":
\t\tvar data := _parse_json_body(body)
\t\t_send_json(peer, 200, _inspect_weapon_summary(str(data.get("path", ""))))
\t\treturn

\tif method == "POST" and path == "/api/auto-map-anims":
\t\tvar data := _parse_json_body(body)
\t\tvar anims: Array = data.get("animations", []) if data.get("animations", []) is Array else []
\t\t_send_json(peer, 200, {
\t\t\t"ok": true,
\t\t\t"mapped": ForgeArmAnimRigBuilder.auto_map_mixamo_animations(anims),
\t\t})
\t\treturn

\tif method == "POST" and path == "/api/apply-inputs":
\t\tvar data := _parse_json_body(body)
\t\tvar bindings: Array = data.get("bindings", []) if data.get("bindings", []) is Array else []
\t\t_send_json(peer, 200, ForgeArmInputMapBuilder.apply_input_map(bindings))
\t\treturn

\tif method == "POST" and path == "/api/build-merged-glb":
\t\tvar data := _parse_json_body(body)
\t\tvar res := _handle_merge_glb(data)
\t\t_send_json(peer, 200, res)
\t\treturn

\tif method == "POST" and path == "/api/build-player-scene":
\t\tvar data := _parse_json_body(body)
\t\tclient["async_pending"] = true
\t\t_handle_build_player_scene_async(peer, data)
\t\treturn

\tif method == "POST" and path == "/api/attach-weapon":
\t\tvar data := _parse_json_body(body)
\t\tclient["async_pending"] = true
\t\t_handle_attach_weapon_async(peer, data)
\t\treturn

\tif method == "POST" and path == "/api/build-all":
\t\tvar data := _parse_json_body(body)
\t\tclient["async_pending"] = true
\t\t_handle_build_all_async(peer, data)
\t\treturn

\t_send_json(peer, 404, {"ok": false, "error": "Unknown route: %s" % path})


func _handle_upload(peer: StreamPeerTCP, query: Dictionary, body: PackedByteArray) -> void:
\tvar kind := str(query.get("kind", "misc")).to_lower()
\tvar raw_name := str(query.get("filename", "asset.glb")).get_file()
\tvar clean_name := _sanitize_filename(raw_name)
\tif clean_name.is_empty():
\t\tclean_name = "asset.glb"

\tvar subdir := "weapons"
\tif kind == "skin":
\t\tsubdir = "characters"
\telif kind == "anim":
\t\tsubdir = "animations"
\telif kind == "player_scene":
\t\tsubdir = "scenes"

\tvar ext := clean_name.get_extension().to_lower()
\tif ext == "zip":
\t\tvar zip_res := _extract_uploaded_zip(clean_name, subdir, kind, body)
\t\t_send_json(peer, 200 if zip_res.get("ok", false) else 400, zip_res)
\t\treturn

\tvar res_path := "res://forgearm_assets/%s/%s" % [subdir, clean_name]
\tvar abs_path := ProjectSettings.globalize_path(res_path)
\tDirAccess.make_dir_recursive_absolute(abs_path.get_base_dir())
\tvar f := FileAccess.open(abs_path, FileAccess.WRITE)
\tif f == null:
\t\t_send_json(peer, 500, {"ok": false, "error": "Could not write %s" % res_path})
\t\treturn
\tf.store_buffer(body)
\tf.close()

\tvar efs := EditorInterface.get_resource_filesystem()
\tfs_scan_safely(efs)

\tvar resp := {"ok": true, "path": res_path, "animations": [], "mapped": {}}
\tif ext == "tscn":
\t\tvar sc_info := _inspect_tscn_summary(res_path)
\t\tresp.merge(sc_info, true)
\telse:
\t\tvar summary := ForgeArmGlbMerger.inspect_glb_summary(res_path)
\t\tvar anims: Array = summary.get("animations", []) if summary.get("animations", []) is Array else []
\t\tresp["animations"] = anims
\t\tresp["mapped"] = ForgeArmAnimRigBuilder.auto_map_mixamo_animations(anims)
\t\tif not summary.get("ok", false):
\t\t\tresp["inspect_warning"] = str(summary.get("error", ""))
\t\tif kind == "weapon":
\t\t\tresp.merge(_inspect_weapon_summary(res_path), true)
\t_send_json(peer, 200, resp)


func _extract_uploaded_zip(clean_name: String, subdir: String, kind: String, body: PackedByteArray) -> Dictionary:
\tvar zip_stem := clean_name.get_basename().strip_edges()
\tif zip_stem.is_empty():
\t\tzip_stem = "mixamo_pack"

\tvar tmp_zip_abs := ProjectSettings.globalize_path("user://forgearm_upload_%d.zip" % Time.get_ticks_msec())
\tvar tf := FileAccess.open(tmp_zip_abs, FileAccess.WRITE)
\tif tf == null:
\t\treturn {"ok": false, "error": "Failed to stage ZIP upload."}
\ttf.store_buffer(body)
\ttf.close()

\tvar zr := ZIPReader.new()
\tvar open_err := zr.open(tmp_zip_abs)
\tif open_err != OK:
\t\tDirAccess.remove_absolute(tmp_zip_abs)
\t\treturn {"ok": false, "error": "Could not open ZIP archive (err %d)" % open_err}

\tvar out_dir_res := "res://forgearm_assets/%s/%s" % [subdir, zip_stem]
\tvar out_dir_abs := ProjectSettings.globalize_path(out_dir_res)
\tDirAccess.make_dir_recursive_absolute(out_dir_abs)

\tvar extracted: Array[String] = []
\tvar clip_stems: Array[String] = []
\tvar file_sizes: Dictionary = {}
\tvar used_names: Dictionary = {}

\tfor entry in zr.get_files():
\t\tif entry.ends_with("/") or entry.contains("__MACOSX"):
\t\t\tcontinue
\t\tvar leaf := entry.get_file()
\t\tif leaf.is_empty() or leaf.begins_with("."):
\t\t\tcontinue
\t\tvar e_ext := leaf.get_extension().to_lower()
\t\tif e_ext != "fbx" and e_ext != "glb" and e_ext != "gltf":
\t\t\tcontinue

\t\tvar data := zr.read_file(entry)
\t\tif data.is_empty():
\t\t\tcontinue

\t\tvar safe_leaf := _sanitize_filename(leaf)
\t\tif used_names.has(safe_leaf):
\t\t\tvar stem := safe_leaf.get_basename()
\t\t\tvar k := 2
\t\t\twhile used_names.has("%s_%d.%s" % [stem, k, e_ext]):
\t\t\t\tk += 1
\t\t\tsafe_leaf = "%s_%d.%s" % [stem, k, e_ext]
\t\tused_names[safe_leaf] = true

\t\tvar dest_res := out_dir_res.path_join(safe_leaf)
\t\tvar dest_abs := ProjectSettings.globalize_path(dest_res)
\t\tvar wf := FileAccess.open(dest_abs, FileAccess.WRITE)
\t\tif wf != null:
\t\t\twf.store_buffer(data)
\t\t\twf.close()
\t\t\textracted.append(dest_res)
\t\t\tclip_stems.append(safe_leaf.get_basename())
\t\t\tfile_sizes[dest_res] = data.size()

\tzr.close()
\tDirAccess.remove_absolute(tmp_zip_abs)

\tif extracted.is_empty():
\t\treturn {"ok": false, "error": "No .fbx, .glb, or .gltf files found inside %s" % clean_name}

\tvar efs := EditorInterface.get_resource_filesystem()
\tfs_scan_safely(efs)

\t# If uploaded in Character Skin dropzone, identify skinned character file (largest or skin-tagged)
\tvar skin_path := extracted[0]
\tvar extra_anims: Array[String] = []
\tif kind == "skin":
\t\tvar best_size := -1
\t\tfor p in extracted:
\t\t\tvar low := p.get_file().to_lower()
\t\t\tvar sz := int(file_sizes.get(p, 0))
\t\t\tvar bonus := 100000000 if (low.contains("t-pose") or low.contains("tpose") or low.contains("skin") or low.contains("character")) else 0
\t\t\tif sz + bonus > best_size:
\t\t\t\tbest_size = sz + bonus
\t\t\t\tskin_path = p
\t\tfor p in extracted:
\t\t\tif p != skin_path:
\t\t\t\textra_anims.append(p)

\treturn {
\t\t"ok": true,
\t\t"is_zip": true,
\t\t"zip_name": clean_name,
\t\t"path": skin_path,
\t\t"skin_path": skin_path,
\t\t"extracted_paths": extracted,
\t\t"extracted_anim_paths": extra_anims,
\t\t"count": extracted.size(),
\t\t"animations": clip_stems,
\t\t"mapped": ForgeArmAnimRigBuilder.auto_map_mixamo_animations(clip_stems),
\t}


func _handle_inspect_character(peer: StreamPeerTCP, path: String) -> void:
\tif path.is_empty():
\t\t_send_json(peer, 400, {"ok": false, "error": "Empty path"})
\t\treturn
\tvar ext := path.get_extension().to_lower()
\tif ext == "glb" or ext == "gltf" or ext == "fbx":
\t\tvar summary := ForgeArmGlbMerger.inspect_glb_summary(path)
\t\tif summary.get("ok", false):
\t\t\tvar anims: Array = summary.get("animations", []) if summary.get("animations", []) is Array else []
\t\t\tsummary["mapped"] = ForgeArmAnimRigBuilder.auto_map_mixamo_animations(anims)
\t\t_send_json(peer, 200 if summary.get("ok", false) else 400, summary)
\t\treturn

\tif ext == "tscn":
\t\tvar sc := _inspect_tscn_summary(path)
\t\t_send_json(peer, 200 if sc.get("ok", false) else 400, sc)
\t\treturn
\t_send_json(peer, 400, {"ok": false, "error": "Unsupported character file (.fbx, .glb, .gltf, .tscn required)"})


func _inspect_tscn_summary(path: String) -> Dictionary:
\tvar res := ResourceLoader.load(path, "", ResourceLoader.CACHE_MODE_REPLACE)
\tif not (res is PackedScene):
\t\treturn {"ok": false, "error": "Not a valid PackedScene: %s" % path}
\tvar inst := (res as PackedScene).instantiate()
\tvar ap := ForgeArmAnimRigBuilder.find_animation_player(inst)
\tvar skel := ForgeArmRigMathSolver.find_best_humanoid_skeleton(inst)
\tvar clips: Array[String] = []
\tif ap != null:
\t\tfor c in ap.get_animation_list():
\t\t\tclips.append(String(c))
\tvar has_weapon := inst.find_child("ForgeArmWeaponAttach", true, false) != null
\tvar bone_count := skel.get_bone_count() if skel != null else 0
\tinst.queue_free()
\treturn {
\t\t"ok": true,
\t\t"path": path,
\t\t"animations": clips,
\t\t"mapped": ForgeArmAnimRigBuilder.auto_map_mixamo_animations(clips),
\t\t"has_skeleton": skel != null,
\t\t"bone_count": bone_count,
\t\t"has_weapon_attached": has_weapon,
\t}


func _inspect_weapon_summary(path: String) -> Dictionary:
\tvar w := ForgeArmGlbExtrasReader.read_weapon_metadata(path)
\tif not w.get("ok", false):
\t\treturn {
\t\t\t"ok": true,
\t\t\t"path": path,
\t\t\t"weapon_ok": false,
\t\t\t"weapon_error": str(w.get("error", "No ForgeArm metadata found.")),
\t\t}
\tvar meta: Dictionary = w.get("metadata", {})
\tvar bones: Dictionary = (meta.get("hand_bone_rotations", {}) as Dictionary).get("bones", {})
\tvar sockets_found: Array[String] = []
\tfor s_name in ["Socket_Muzzle", "Socket_Eject", "Socket_Optic_ADS", "Socket_Grip_Right"]:
\t\tsockets_found.append(s_name)
\treturn {
\t\t"ok": true,
\t\t"path": path,
\t\t"weapon_ok": true,
\t\t"weapon_name": str(meta.get("name", meta.get("weapon_id", path.get_file()))),
\t\t"weapon_category": str(meta.get("category", "rifle")),
\t\t"grip_bones": bones.size(),
\t\t"sockets": sockets_found,
\t}


func _handle_merge_glb(data: Dictionary) -> Dictionary:
\tvar skin_path := str(data.get("skin_path", "")).strip_edges()
\tvar anim_paths: Array = data.get("anim_paths", []) if data.get("anim_paths", []) is Array else []
\tvar out_path := str(data.get("output_path", "res://forgearm_assets/characters/player_merged.glb")).strip_edges()
\tvar force_in_place := bool(data.get("force_in_place", true))
\tvar res := ForgeArmGlbMerger.merge_character_and_animations(skin_path, anim_paths, out_path, true, force_in_place)
\tif res.get("ok", false):
\t\tvar clips: Array = res.get("animations", []) if res.get("animations", []) is Array else []
\t\tres["mapped"] = ForgeArmAnimRigBuilder.auto_map_mixamo_animations(clips)
\t\tvar efs := EditorInterface.get_resource_filesystem()
\t\tfs_scan_safely(efs)
\treturn res


func _wait_and_reimport(targets: Array[String]) -> void:
\tvar efs := EditorInterface.get_resource_filesystem()
\tvar needs_scan := false
\tfor t in targets:
\t\tif not t.is_empty() and not ResourceLoader.exists(t):
\t\t\tneeds_scan = true
\t\t\tbreak
\tif needs_scan:
\t\tfs_scan_safely(efs)
\tvar tree := EditorInterface.get_base_control().get_tree()
\tvar clean_targets := PackedStringArray()
\tfor t in targets:
\t\tif not t.is_empty() and not t.ends_with(".tscn") and FileAccess.file_exists(ProjectSettings.globalize_path(t)):
\t\t\tclean_targets.append(t)
\tfor _f in range(120):
\t\tvar all_ready := true
\t\tfor t in targets:
\t\t\tif not t.is_empty() and not ResourceLoader.exists(t):
\t\t\t\tall_ready = false
\t\t\t\tbreak
\t\tif not efs.is_scanning() and all_ready:
\t\t\tbreak
\t\tawait tree.process_frame
\tif not clean_targets.is_empty():
\t\tefs.reimport_files(clean_targets)
\t\tfor _r in range(240):
\t\t\tawait tree.process_frame
\t\t\tif not efs.is_scanning():
\t\t\t\tbreak


func _build_player_root_async(data: Dictionary, logs: Array[String]) -> Dictionary:
\tvar char_source_path := str(data.get("character_path", data.get("skin_path", ""))).strip_edges()
\tif char_source_path.is_empty():
\t\treturn {"ok": false, "status": 400, "error": "Character GLB/FBX path is required."}

\tawait _wait_and_reimport([char_source_path])

\tvar char_inst: Node = null
\tvar char_packed := ResourceLoader.load(char_source_path, "", ResourceLoader.CACHE_MODE_REPLACE) as PackedScene
\tif char_packed != null:
\t\tchar_inst = char_packed.instantiate()

\tvar skeleton := ForgeArmRigMathSolver.find_best_humanoid_skeleton(char_inst) if char_inst != null else null
\t# Fallback: load directly via GLTFDocument / FBXDocument if Editor import cache lacked Skeleton3D
\tif skeleton == null:
\t\tvar low_char := char_source_path.to_lower()
\t\tvar abs_char := ProjectSettings.globalize_path(char_source_path) if char_source_path.begins_with("res://") else char_source_path
\t\tvar rt_scene: Node = null
\t\tif low_char.ends_with(".glb") or low_char.ends_with(".gltf"):
\t\t\tvar gdoc := GLTFDocument.new()
\t\t\tvar gstate := GLTFState.new()
\t\t\tif gdoc.append_from_file(abs_char, gstate) == OK:
\t\t\t\trt_scene = gdoc.generate_scene(gstate)
\t\telif low_char.ends_with(".fbx"):
\t\t\tvar fdoc := FBXDocument.new()
\t\t\tvar fstate := FBXState.new()
\t\t\tif fdoc.append_from_file(abs_char, fstate) == OK:
\t\t\t\trt_scene = fdoc.generate_scene(fstate)
\t\tif rt_scene != null:
\t\t\tForgeArmGlbMerger._convert_importer_meshes_to_mesh_instances(rt_scene, rt_scene)
\t\t\tvar rt_skel := ForgeArmRigMathSolver.find_best_humanoid_skeleton(rt_scene)
\t\t\tif rt_skel != null:
\t\t\t\tif char_inst != null:
\t\t\t\t\tchar_inst.queue_free()
\t\t\t\tchar_inst = rt_scene
\t\t\t\tskeleton = rt_skel
\t\t\telse:
\t\t\t\trt_scene.queue_free()

\tif char_inst == null:
\t\treturn {"ok": false, "status": 500, "error": "Godot could not load %s yet. Click Build again once import finishes." % char_source_path}

\tvar player_root := CharacterBody3D.new()
\tplayer_root.name = "ForgeArmPlayer"

\tvar visual_root := Node3D.new()
\tvisual_root.name = "VisualRoot"
\tplayer_root.add_child(visual_root)
\tvisual_root.owner = player_root

\tchar_inst.name = "CharacterModel"
\tvisual_root.add_child(char_inst)
\tchar_inst.owner = player_root
\tif not char_inst.scene_file_path.is_empty():
\t\tplayer_root.set_editable_instance(char_inst, true)

\tif skeleton == null:
\t\tvar glb_info := ForgeArmGlbMerger.inspect_glb_summary(char_source_path)
\t\tvar s_cnt := int(glb_info.get("skins", 0))
\t\tvar m_cnt := int(glb_info.get("meshes", 0))
\t\tvar n_cnt := int(glb_info.get("nodes", 0))
\t\tplayer_root.queue_free()
\t\treturn {
\t\t\t"ok": false,
\t\t\t"status": 400,
\t\t\t"error": "No Skeleton3D found inside %s (meshes=%d, skins=%d, nodes=%d). Re-run Step 1 Merge using a Mixamo 'With Skin' character so skin & mesh are embedded." % [char_source_path.get_file(), m_cnt, s_cnt, n_cnt]
\t\t}

\tvar analysis := ForgeArmRigMathSolver.analyze_skeleton(skeleton)
\tif not analysis.get("ok", false):
\t\tplayer_root.queue_free()
\t\treturn {"ok": false, "status": 400, "error": str(analysis.get("error", "Skeleton math analysis failed."))}

\tvar bb_min: Vector3 = analysis.get("bb_min", Vector3(-0.3, 0.0, -0.3))
\tvar bb_max: Vector3 = analysis.get("bb_max", Vector3(0.3, 1.75, 0.3))
\tvar char_h := clampf(bb_max.y - bb_min.y, 1.0, 2.4)
\tvar col := CollisionShape3D.new()
\tcol.name = "CollisionShape3D"
\tvar cap := CapsuleShape3D.new()
\tcap.height = char_h
\tcap.radius = clampf(char_h * 0.18, 0.24, 0.45)
\tcol.shape = cap
\tcol.position = Vector3(0.0, char_h * 0.5, 0.0)
\tplayer_root.add_child(col)
\tcol.owner = player_root

\tvar cam_cfg: Dictionary = data.get("camera_config", {}) if data.get("camera_config", {}) is Dictionary else {}
\tvar auto_align := bool(cam_cfg.get("auto_align_forward", true))
\tvar flip_180 := bool(cam_cfg.get("flip_180", false))
\tvar char_fwd: Vector3 = analysis.get("char_fwd", Vector3(0, 0, -1))
\tvar align_yaw := 0.0
\tif auto_align:
\t\talign_yaw = atan2(char_fwd.x, -char_fwd.z)
\tif flip_180:
\t\talign_yaw += PI
\tif char_inst is Node3D:
\t\t(char_inst as Node3D).rotation.y = align_yaw
\tlogs.append("Aligned character facing yaw=%.1f deg (solved fwd=%s)" % [rad_to_deg(align_yaw), str(char_fwd)])

\tvar anim_player := ForgeArmAnimRigBuilder.find_animation_player(char_inst)
\tvar anim_map: Dictionary = data.get("anim_map", {}) if data.get("anim_map", {}) is Dictionary else {}
\tvar anim_cfg: Dictionary = data.get("anim_config", {}) if data.get("anim_config", {}) is Dictionary else {}
\tvar upper_indices: Array[int] = []
\tupper_indices.assign(analysis.get("upper_body_indices", []))

\tvar has_reload := false
\tvar has_fire := false
\tvar has_turn_left := false
\tvar has_turn_right := false
\tif anim_player != null:
\t\tvar anim_res := ForgeArmAnimRigBuilder.build_animation_rig(
\t\t\tplayer_root, anim_player, skeleton, anim_map, anim_cfg, upper_indices
\t\t)
\t\tif anim_res.get("ok", false):
\t\t\thas_reload = bool(anim_res.get("has_reload", false))
\t\t\thas_fire = bool(anim_res.get("has_fire", false))
\t\t\thas_turn_left = bool(anim_res.get("has_turn_left", false))
\t\t\thas_turn_right = bool(anim_res.get("has_turn_right", false))
\t\t\tvar stripped_cnt := int(anim_res.get("in_place_stripped", 0))
\t\t\tvar ip_txt := (", %d locked In-Place" % stripped_cnt) if stripped_cnt > 0 else ""
\t\t\tlogs.append("AnimationTree rigged (%d mapped states%s)" % [(anim_res.get("mapped_slots", {}) as Dictionary).size(), ip_txt])
\t\telse:
\t\t\tlogs.append("AnimTree note: %s" % str(anim_res.get("error", "")))

\tForgeArmPlayerRigBuilder.build_camera_rig(player_root, char_h, cam_cfg)
\tvar weapon_cfg: Dictionary = data.get("weapon_config", {}) if data.get("weapon_config", {}) is Dictionary else {}
\tvar ctrl_script := ForgeArmPlayerRigBuilder.ensure_player_controller_script()
\tif ctrl_script != null:
\t\tplayer_root.set_script(ctrl_script)
\t\tplayer_root.set("walk_speed", float(anim_cfg.get("walk_speed", 2.6)))
\t\tplayer_root.set("run_speed", float(anim_cfg.get("run_speed", 5.2)))
\t\tplayer_root.set("sprint_speed", float(anim_cfg.get("sprint_speed", 7.4)))
\t\tplayer_root.set("crouch_speed", float(anim_cfg.get("crouch_speed", 2.0)))
\t\tplayer_root.set("anim_blend_smooth", float(anim_cfg.get("anim_blend_smooth", 10.0)))
\t\tplayer_root.set("movement_basis_mode", str(cam_cfg.get("movement_basis_mode", "camera_planar")))
\t\tplayer_root.set("facing_mode", str(cam_cfg.get("facing_mode", "free_run_aim_override")))
\t\tplayer_root.set("face_aim_on_fire", bool(cam_cfg.get("face_aim_on_fire", true)))
\t\tplayer_root.set("enable_aim_offset", bool(cam_cfg.get("enable_aim_offset", true)))
\t\tplayer_root.set("enable_turn_in_place", bool(cam_cfg.get("enable_turn_in_place", true)))
\t\tplayer_root.set("turn_in_place_deadzone_deg", float(cam_cfg.get("turn_in_place_deadzone_deg", 48.0)))
\t\tvar typed_cams: Array[String] = []
\t\ttyped_cams.assign(cam_cfg.get("enabled_cameras", ["tps_shoulder", "tps_orbit", "fps"]))
\t\tplayer_root.set("enabled_cameras", typed_cams)
\t\tplayer_root.set("default_camera_mode", str(cam_cfg.get("default_camera", "tps_shoulder")))
\t\tplayer_root.set("shoulder_offset_x", float(cam_cfg.get("shoulder_offset_x", 0.48)))
\t\tplayer_root.set("shoulder_dist", float(cam_cfg.get("shoulder_dist", 2.1)))
\t\tplayer_root.set("base_fov", float(cam_cfg.get("base_fov", 70.0)))
\t\tplayer_root.set("ads_fov", float(weapon_cfg.get("ads_fov", cam_cfg.get("ads_fov", 52.0))))
\t\tplayer_root.set("has_reload_anim", has_reload)
\t\tplayer_root.set("has_fire_anim", has_fire)
\t\tplayer_root.set("has_turn_left_anim", has_turn_left)
\t\tplayer_root.set("has_turn_right_anim", has_turn_right)
\t\tplayer_root.set("visual_root_path", NodePath("VisualRoot"))
\t\tplayer_root.set("anim_tree_path", NodePath("AnimationTree"))
\tlogs.append("CameraRig & Forward/Aim built (facing=%s, basis=%s, aim_offset=%s, turn_dz=%.0f°)" % [
\t\tstr(cam_cfg.get("facing_mode", "free_run_aim_override")),
\t\tstr(cam_cfg.get("movement_basis_mode", "camera_planar")),
\t\tstr(bool(cam_cfg.get("enable_aim_offset", true))),
\t\tfloat(cam_cfg.get("turn_in_place_deadzone_deg", 48.0)),
\t])

\tvar input_bindings: Array = data.get("input_bindings", []) if data.get("input_bindings", []) is Array else []
\tif not input_bindings.is_empty():
\t\tvar in_res := ForgeArmInputMapBuilder.apply_input_map(input_bindings)
\t\tlogs.append("InputMap saved (%d actions in ProjectSettings)" % int(in_res.get("count", 0)))

\treturn {
\t\t"ok": true,
\t\t"player_root": player_root,
\t\t"skeleton": skeleton,
\t\t"analysis": analysis,
\t\t"has_anim_player": anim_player != null,
\t}


func _get_basis_uniform_scale(b: Basis) -> float:
\tvar s := b.get_scale()
\treturn (absf(s.x) + absf(s.y) + absf(s.z)) / 3.0


func _arr_to_vec3_local(v: Variant) -> Vector3:
\tif v is Vector3:
\t\treturn v as Vector3
\tif v is Array and (v as Array).size() >= 3:
\t\tvar a := v as Array
\t\treturn Vector3(float(a[0]), float(a[1]), float(a[2]))
\treturn Vector3.ZERO


func _arr_to_quat_local(v: Variant) -> Quaternion:
\tif v is Quaternion:
\t\treturn (v as Quaternion).normalized()
\tif v is Array and (v as Array).size() >= 4:
\t\tvar a := v as Array
\t\treturn Quaternion(float(a[0]), float(a[1]), float(a[2]), float(a[3])).normalized()
\treturn Quaternion.IDENTITY


func _get_calibrated_bone_attach_transform(
\tattach_dict: Dictionary,
\tr_calib_r: Basis,
\tmeters_to_hand_units: float = 1.0
) -> Transform3D:
\tvar pos_m := _arr_to_vec3_local(attach_dict.get("weapon_offset_position", [0.0, 0.0, 0.0]))
\tvar quat := _arr_to_quat_local(attach_dict.get("weapon_offset_quaternion", [0.0, 0.0, 0.0, 1.0]))
\tvar r_inv := r_calib_r.orthonormalized().inverse()
\tvar rot_basis := (r_inv * Basis(quat)).orthonormalized().scaled(Vector3.ONE * meters_to_hand_units)
\tvar local_pos := r_inv * (pos_m * meters_to_hand_units)
\treturn Transform3D(rot_basis, local_pos)


func _ensure_grip_modifier_script() -> Script:
\tvar src_abs := ProjectSettings.globalize_path(GRIP_MODIFIER_ADDON_PATH)
\tif FileAccess.file_exists(src_abs):
\t\tvar raw_src := FileAccess.get_file_as_string(src_abs)
\t\tvar clean_lines: PackedStringArray = []
\t\tfor ln in raw_src.split("\\n"):
\t\t\tif ln.strip_edges().begins_with("class_name "):
\t\t\t\tcontinue
\t\t\tclean_lines.append(ln)
\t\tvar clean_src := "\\n".join(clean_lines)
\t\tvar dst_abs := ProjectSettings.globalize_path(GRIP_MODIFIER_RUNTIME_PATH)
\t\tDirAccess.make_dir_recursive_absolute(dst_abs.get_base_dir())
\t\tvar wf := FileAccess.open(dst_abs, FileAccess.WRITE)
\t\tif wf != null:
\t\t\twf.store_string(clean_src)
\t\t\twf.close()
\tvar efs := EditorInterface.get_resource_filesystem()
\tif efs != null:
\t\tefs.update_file(GRIP_MODIFIER_RUNTIME_PATH)
\tvar scr := ResourceLoader.load(GRIP_MODIFIER_RUNTIME_PATH, "", ResourceLoader.CACHE_MODE_REPLACE) as Script
\tif scr != null and scr.resource_path != GRIP_MODIFIER_RUNTIME_PATH:
\t\tscr.take_over_path(GRIP_MODIFIER_RUNTIME_PATH)
\treturn scr


func _compute_node_scale_to_root(root: Node, target: Node) -> float:
\tvar s := 1.0
\tvar cur: Node = target
\twhile cur != null and cur != root:
\t\tif cur is Node3D:
\t\t\ts *= _get_basis_uniform_scale((cur as Node3D).transform.basis)
\t\tcur = cur.get_parent()
\treturn maxf(0.0001, s)


func _attach_weapon_to_player_root(
\tplayer_root: Node,
\tskeleton: Skeleton3D,
\tanalysis: Dictionary,
\tweapon_path: String,
\thas_anim_player: bool,
\tgrip_cfg: Dictionary,
\tweapon_cfg: Dictionary,
\tlogs: Array[String]
) -> Dictionary:
\t# Remove any previously attached ForgeArm weapon nodes cleanly so re-attaching is idempotent
\tfor old_name in ["ForgeArmWeaponAttach", "ForgeArmGripModifier"]:
\t\tvar existing := skeleton.get_node_or_null(old_name)
\t\tif existing != null:
\t\t\tskeleton.remove_child(existing)
\t\t\texisting.queue_free()

\tvar w_meta_res := ForgeArmGlbExtrasReader.read_weapon_metadata(weapon_path)
\tvar w_meta: Dictionary = w_meta_res.get("metadata", {}) if w_meta_res.get("ok", false) else {}
\tvar w_packed := ResourceLoader.load(weapon_path, "", ResourceLoader.CACHE_MODE_REPLACE) as PackedScene
\tif w_packed == null:
\t\treturn {"ok": false, "error": "Godot could not load weapon scene: %s" % weapon_path}

\tvar right_arm: Array = analysis.get("right_arm", [])
\tvar right_hand_idx := int(right_arm[2]) if right_arm.size() >= 3 else 0

\t# Add SkeletonModifier3D BEFORE BoneAttachment3D so grip/aim alignment evaluates cleanly first
\tvar grip_node_path := ""
\tif bool(grip_cfg.get("enabled", true)) and not w_meta.is_empty():
\t\tvar grip_scr := _ensure_grip_modifier_script()
\t\tvar grip_gd := grip_scr as GDScript
\t\tif grip_gd != null:
\t\t\tvar mod: Variant = grip_gd.new()
\t\t\tmod.name = "ForgeArmGripModifier"
\t\t\tmod.apply_rig_and_weapon(analysis, w_meta)
\t\t\tmod.pose_right_aim_arm = bool(grip_cfg.get("pose_right_aim_arm", not has_anim_player))
\t\t\tmod.aim_align_weapon = bool(grip_cfg.get("aim_align_weapon", true))
\t\t\tif grip_cfg.has("aim_align_blend"):
\t\t\t\tmod.aim_align_blend = float(grip_cfg.get("aim_align_blend", 0.98))
\t\t\tskeleton.add_child(mod)
\t\t\tmod.owner = player_root
\t\t\tgrip_node_path = String(player_root.get_path_to(mod))
\t\t\tlogs.append("Attached ForgeArmGripModifier (%d finger bones, aim_align=%s)" % [
\t\t\t\tint(analysis.get("matched_finger_bones", 0)),
\t\t\t\tstr(mod.aim_align_weapon),
\t\t\t])
\t\telse:
\t\t\tlogs.append("Warning: Could not load %s" % GRIP_MODIFIER_RUNTIME_PATH)
\telif w_meta.is_empty():
\t\tlogs.append("Note: No ForgeArm glTF extras inside %s — attached with Muzzle/Recoil FX." % weapon_path.get_file())

\tvar attach := BoneAttachment3D.new()
\tattach.name = "ForgeArmWeaponAttach"
\tattach.use_external_skeleton = false
\tattach.bone_name = skeleton.get_bone_name(right_hand_idx)
\tattach.bone_idx = right_hand_idx
\tskeleton.add_child(attach)
\tattach.owner = player_root

\tvar w_inst := w_packed.instantiate()
\tw_inst.name = "WeaponMesh"
\tif w_inst is Node3D and not w_meta.is_empty():
\t\tvar attach_dict: Dictionary = w_meta.get("bone_attach", {})
\t\tvar r_calib_r: Basis = analysis.get("r_calib_right_hand", Basis.IDENTITY)
\t\tvar skel_world_s := _compute_node_scale_to_root(player_root, skeleton)
\t\tvar bone_s := _get_basis_uniform_scale(skeleton.get_bone_global_pose(right_hand_idx).basis)
\t\tvar hand_scale := 1.0 / maxf(0.0001, skel_world_s * bone_s)
\t\t(w_inst as Node3D).transform = _get_calibrated_bone_attach_transform(
\t\t\tattach_dict, r_calib_r, hand_scale
\t\t)

\tvar w_pivot := ForgeArmWeaponRigBuilder.rig_weapon_instance(player_root, attach, w_inst, w_meta, weapon_cfg)
\tvar weapon_rig_node_path := String(player_root.get_path_to(w_pivot))
\tlogs.append("Weapon Rig built on bone [%s] (FX=%s, toggle=%s)" % [
\t\tattach.bone_name,
\t\tstr(bool(weapon_cfg.get("muzzle_flash", true))),
\t\tstr(bool(weapon_cfg.get("enable_weapon_rig", true))),
\t])

\tplayer_root.set("grip_modifier_path", NodePath(grip_node_path) if not grip_node_path.is_empty() else NodePath(""))
\tplayer_root.set("weapon_rig_path", NodePath(weapon_rig_node_path))
\tplayer_root.set("ads_fov", float(weapon_cfg.get("ads_fov", 52.0)))

\treturn {
\t\t"ok": true,
\t\t"weapon_name": str(w_meta.get("name", weapon_path.get_file())),
\t\t"grip_bones": int(analysis.get("matched_finger_bones", 0)),
\t}


func _save_and_open_scene(peer: StreamPeerTCP, player_root: Node, scene_path: String, extra: Dictionary, open_after: bool, logs: Array[String]) -> void:
\tvar abs_scene := ProjectSettings.globalize_path(scene_path)
\tDirAccess.make_dir_recursive_absolute(abs_scene.get_base_dir())
\tvar packed := PackedScene.new()
\tvar pack_err := packed.pack(player_root)
\tplayer_root.queue_free()
\tif pack_err != OK:
\t\t_send_json(peer, 500, {"ok": false, "error": "PackedScene.pack failed (err %d)" % pack_err})
\t\treturn
\tvar save_err := ResourceSaver.save(packed, scene_path)
\tif save_err != OK:
\t\t_send_json(peer, 500, {"ok": false, "error": "ResourceSaver failed (err %d)" % save_err})
\t\treturn

\tvar efs := EditorInterface.get_resource_filesystem()
\tif efs != null:
\t\tefs.update_file(scene_path)
\tif scene_path in EditorInterface.get_open_scenes():
\t\tEditorInterface.reload_scene_from_path(scene_path)
\tif open_after:
\t\tEditorInterface.open_scene_from_path(scene_path)

\tvar out := {"ok": true, "scene_path": scene_path, "logs": logs}
\tout.merge(extra, true)
\t_send_json(peer, 200, out)


func _handle_build_player_scene_async(peer: StreamPeerTCP, data: Dictionary) -> void:
\tvar logs: Array[String] = []
\tvar player_scene_path := str(data.get("player_scene_path", "res://forgearm_rigs/player.tscn")).strip_edges()
\tvar built := await _build_player_root_async(data, logs)
\tif not built.get("ok", false):
\t\t_send_json(peer, int(built.get("status", 400)), {"ok": false, "error": str(built.get("error", "Player build failed."))})
\t\treturn
\tvar player_root := built["player_root"] as Node
\t_save_and_open_scene(peer, player_root, player_scene_path, {}, bool(data.get("open_after_build", true)), logs)


func _handle_attach_weapon_async(peer: StreamPeerTCP, data: Dictionary) -> void:
\tvar logs: Array[String] = []
\tvar player_scene_path := str(data.get("player_scene_path", "")).strip_edges()
\tvar weapon_path := str(data.get("weapon_path", "")).strip_edges()
\tvar output_scene_path := str(data.get("output_scene_path", player_scene_path)).strip_edges()
\tif output_scene_path.is_empty():
\t\toutput_scene_path = player_scene_path

\tif player_scene_path.is_empty() or weapon_path.is_empty():
\t\t_send_json(peer, 400, {"ok": false, "error": "Both Player Scene (.tscn) and Weapon (.glb/.tscn) paths are required."})
\t\treturn

\tawait _wait_and_reimport([player_scene_path, weapon_path])

\tif player_scene_path.to_lower().ends_with(".tscn"):
\t\tvar abs_player := ProjectSettings.globalize_path(player_scene_path)
\t\tif FileAccess.file_exists(abs_player):
\t\t\tvar raw_tscn := FileAccess.get_file_as_string(abs_player)
\t\t\tif raw_tscn.contains("class_name ForgeArmGripModifier"):
\t\t\t\tvar cleaned_tscn := raw_tscn.replace("class_name ForgeArmGripModifier\\n", "").replace("class_name ForgeArmGripModifier", "")
\t\t\t\tvar wf := FileAccess.open(abs_player, FileAccess.WRITE)
\t\t\t\tif wf != null:
\t\t\t\t\twf.store_string(cleaned_tscn)
\t\t\t\t\twf.close()

\tvar p_packed := ResourceLoader.load(player_scene_path, "", ResourceLoader.CACHE_MODE_REPLACE) as PackedScene
\tif p_packed == null:
\t\t_send_json(peer, 404, {"ok": false, "error": "Could not load Player Scene: %s" % player_scene_path})
\t\treturn

\tvar player_root := p_packed.instantiate()
\tvar skeleton := ForgeArmRigMathSolver.find_best_humanoid_skeleton(player_root)
\tif skeleton == null:
\t\tplayer_root.queue_free()
\t\t_send_json(peer, 400, {"ok": false, "error": "No Skeleton3D found inside %s" % player_scene_path})
\t\treturn

\tvar analysis := ForgeArmRigMathSolver.analyze_skeleton(skeleton)
\tif not analysis.get("ok", false):
\t\tplayer_root.queue_free()
\t\t_send_json(peer, 400, {"ok": false, "error": str(analysis.get("error", "Skeleton math analysis failed."))})
\t\treturn

\tvar ap := ForgeArmAnimRigBuilder.find_animation_player(player_root)
\tvar grip_cfg: Dictionary = data.get("grip_config", {}) if data.get("grip_config", {}) is Dictionary else {}
\tvar weapon_cfg: Dictionary = data.get("weapon_config", {}) if data.get("weapon_config", {}) is Dictionary else {}
\tvar att := _attach_weapon_to_player_root(player_root, skeleton, analysis, weapon_path, ap != null, grip_cfg, weapon_cfg, logs)
\tif not att.get("ok", false):
\t\tplayer_root.queue_free()
\t\t_send_json(peer, 400, {"ok": false, "error": str(att.get("error", "Weapon attach failed."))})
\t\treturn

\t_save_and_open_scene(peer, player_root, output_scene_path, {
\t\t"weapon_name": att.get("weapon_name", ""),
\t\t"grip_bones": att.get("grip_bones", 0),
\t}, bool(data.get("open_after_build", true)), logs)


func _handle_build_all_async(peer: StreamPeerTCP, data: Dictionary) -> void:
\tvar logs: Array[String] = []
\tvar skin_path := str(data.get("skin_path", data.get("character_path", ""))).strip_edges()
\tvar anim_paths: Array = data.get("anim_paths", []) if data.get("anim_paths", []) is Array else []
\tvar merged_glb_path := str(data.get("merged_glb_path", "res://forgearm_assets/characters/player_merged.glb")).strip_edges()
\tvar player_scene_path := str(data.get("player_scene_path", "res://forgearm_rigs/player_armed.tscn")).strip_edges()
\tvar weapon_path := str(data.get("weapon_path", "")).strip_edges()

\tvar char_source_path := skin_path
\tif not anim_paths.is_empty():
\t\tvar merge_res := ForgeArmGlbMerger.merge_character_and_animations(skin_path, anim_paths, merged_glb_path, true)
\t\tif not merge_res.get("ok", false):
\t\t\t_send_json(peer, 400, {"ok": false, "error": str(merge_res.get("error", "GLB merge failed."))})
\t\t\treturn
\t\tchar_source_path = merged_glb_path
\t\tlogs.append("Merged 1 unified GLB (%d animations) -> %s" % [int(merge_res.get("animation_count", 0)), merged_glb_path])

\tvar build_data := data.duplicate()
\tbuild_data["character_path"] = char_source_path
\tvar built := await _build_player_root_async(build_data, logs)
\tif not built.get("ok", false):
\t\t_send_json(peer, int(built.get("status", 400)), {"ok": false, "error": str(built.get("error", "Player build failed."))})
\t\treturn

\tvar player_root := built["player_root"] as Node
\tvar skeleton := built["skeleton"] as Skeleton3D
\tvar analysis := built["analysis"] as Dictionary
\tvar has_anim_player := bool(built.get("has_anim_player", false))

\tif not weapon_path.is_empty():
\t\tawait _wait_and_reimport([weapon_path])
\t\tvar grip_cfg: Dictionary = data.get("grip_config", {}) if data.get("grip_config", {}) is Dictionary else {}
\t\tvar weapon_cfg: Dictionary = data.get("weapon_config", {}) if data.get("weapon_config", {}) is Dictionary else {}
\t\tvar att := _attach_weapon_to_player_root(player_root, skeleton, analysis, weapon_path, has_anim_player, grip_cfg, weapon_cfg, logs)
\t\tif not att.get("ok", false):
\t\t\tplayer_root.queue_free()
\t\t\t_send_json(peer, 400, {"ok": false, "error": str(att.get("error", "Weapon attach failed."))})
\t\t\treturn

\t_save_and_open_scene(peer, player_root, player_scene_path, {
\t\t"merged_glb_path": char_source_path,
\t}, bool(data.get("open_after_build", true)), logs)


func fs_scan_safely(efs: EditorFileSystem) -> void:
\tif efs == null or efs.is_scanning():
\t\treturn
\tvar now := Time.get_ticks_msec()
\tif now - _last_scan_msec < 1200:
\t\treturn
\t_last_scan_msec = now
\tefs.scan()


func _scan_project_files() -> Array[String]:
\tvar out: Array[String] = []
\t_scan_dir_recursive("res://", out)
\tout.sort()
\treturn out


func _scan_dir_recursive(dir_path: String, out: Array[String]) -> void:
\tvar da := DirAccess.open(dir_path)
\tif da == null:
\t\treturn
\tda.list_dir_begin()
\tvar item := da.get_next()
\twhile not item.is_empty():
\t\tif item.begins_with("."):
\t\t\titem = da.get_next()
\t\t\tcontinue
\t\tvar full := dir_path.path_join(item) if dir_path != "res://" else "res://" + item
\t\tif da.current_is_dir():
\t\t\tif item != "addons" and item != ".godot":
\t\t\t\t_scan_dir_recursive(full, out)
\t\telse:
\t\t\tvar ext := item.get_extension().to_lower()
\t\t\tif ext == "glb" or ext == "gltf" or ext == "fbx" or ext == "tscn":
\t\t\t\tout.append(full)
\t\titem = da.get_next()
\tda.list_dir_end()


func _sanitize_filename(raw: String) -> String:
\tvar out := ""
\tfor ch_i in raw.length():
\t\tvar c := raw[ch_i]
\t\tvar code := raw.unicode_at(ch_i)
\t\tif (code >= 48 and code <= 57) or (code >= 65 and code <= 90) or (code >= 97 and code <= 122) or c == "_" or c == "-" or c == ".":
\t\t\tout += c
\t\telse:
\t\t\tout += "_"
\treturn out.replace("..", "")


func _find_header_end(buf: PackedByteArray) -> int:
\tfor i in range(0, buf.size() - 3):
\t\tif buf[i] == 13 and buf[i + 1] == 10 and buf[i + 2] == 13 and buf[i + 3] == 10:
\t\t\treturn i + 4
\treturn -1


func _parse_content_length(header_bytes: PackedByteArray) -> int:
\tvar text := header_bytes.get_string_from_utf8()
\tfor line in text.split("\\r\\n"):
\t\tvar low := line.to_lower()
\t\tif low.begins_with("content-length:"):
\t\t\treturn int(line.substr(15).strip_edges())
\treturn 0


func _parse_http_request(buf: PackedByteArray, header_end: int, content_len: int) -> Dictionary:
\tvar head := buf.slice(0, header_end).get_string_from_utf8()
\tvar lines := head.split("\\r\\n")
\tvar req_line := lines[0] if not lines.is_empty() else "GET / HTTP/1.1"
\tvar parts := req_line.split(" ")
\tvar method := parts[0] if parts.size() >= 1 else "GET"
\tvar raw_target := parts[1] if parts.size() >= 2 else "/"

\tvar path := raw_target
\tvar query: Dictionary = {}
\tvar q_pos := raw_target.find("?")
\tif q_pos >= 0:
\t\tpath = raw_target.substr(0, q_pos)
\t\tvar qs := raw_target.substr(q_pos + 1)
\t\tfor kv in qs.split("&"):
\t\t\tvar eq := kv.find("=")
\t\t\tif eq >= 0:
\t\t\t\tquery[kv.substr(0, eq).uri_decode()] = kv.substr(eq + 1).uri_decode()

\tvar body := buf.slice(header_end, mini(buf.size(), header_end + content_len))
\treturn {"method": method, "path": path, "query": query, "body": body}


func _parse_json_body(body: PackedByteArray) -> Dictionary:
\tif body.is_empty():
\t\treturn {}
\tvar parsed: Variant = JSON.parse_string(body.get_string_from_utf8())
\tif parsed is Dictionary:
\t\treturn parsed as Dictionary
\treturn {}


func _send_json(peer: StreamPeerTCP, status: int, data: Dictionary) -> void:
\tvar bytes := JSON.stringify(data).to_utf8_buffer()
\t_send_response(peer, status, "application/json; charset=utf-8", bytes)


func _send_response(peer: StreamPeerTCP, status: int, content_type: String, body: PackedByteArray) -> void:
\tvar status_txt := "OK" if status == 200 else ("No Content" if status == 204 else ("Bad Request" if status == 400 else ("Not Found" if status == 404 else "Internal Server Error")))
\tvar header := (
\t\t"HTTP/1.1 %d %s\\r\\n"
\t\t+ "Content-Type: %s\\r\\n"
\t\t+ "Content-Length: %d\\r\\n"
\t\t+ "Access-Control-Allow-Origin: *\\r\\n"
\t\t+ "Access-Control-Allow-Methods: GET, POST, OPTIONS\\r\\n"
\t\t+ "Access-Control-Allow-Headers: Content-Type\\r\\n"
\t\t+ "Cache-Control: no-store\\r\\n"
\t\t+ "Connection: close\\r\\n\\r\\n"
\t) % [status, status_txt, content_type, body.size()]
\tvar packet := header.to_utf8_buffer()
\tpacket.append_array(body)
\tfor c in _clients:
\t\tif (c as Dictionary).get("peer", null) == peer:
\t\t\tc["tx"] = packet
\t\t\tc["tx_offset"] = 0
\t\t\tc["async_pending"] = false
\t\t\treturn
`;

export const GRIP_DOCK_GD = `@tool
extends VBoxContainer

## Ultra-minimal ForgeArm Studio Godot 4.7 Dock:
## Toggle Web UI Host ON/OFF and copy the hosted URL.

var _server: Node = null
var _host_toggle: CheckButton
var _url_edit: LineEdit
var _copy_btn: Button
var _status_label: Label


func _init() -> void:
\tadd_theme_constant_override("separation", 10)

\tvar title := Label.new()
\ttitle.text = "ForgeArm Studio"
\ttitle.add_theme_font_size_override("font_size", 15)
\tadd_child(title)

\tvar sub := Label.new()
\tsub.text = "Web-Hosted Character, Mixamo, Weapon Rig, Camera & Input Studio"
\tsub.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
\tsub.modulate = Color(0.70, 0.74, 0.82)
\tsub.add_theme_font_size_override("font_size", 11)
\tadd_child(sub)

\tadd_child(HSeparator.new())

\t_host_toggle = CheckButton.new()
\t_host_toggle.text = "Host Web UI"
\t_host_toggle.toggled.connect(_on_host_toggled)
\tadd_child(_host_toggle)

\tvar url_row := HBoxContainer.new()
\turl_row.add_theme_constant_override("separation", 6)
\tadd_child(url_row)

\t_url_edit = LineEdit.new()
\t_url_edit.editable = false
\t_url_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
\t_url_edit.text = "http://127.0.0.1:8085"
\turl_row.add_child(_url_edit)

\t_copy_btn = Button.new()
\t_copy_btn.text = "Copy URL"
\t_copy_btn.pressed.connect(_on_copy_pressed)
\turl_row.add_child(_copy_btn)

\t_status_label = Label.new()
\t_status_label.text = "Stopped"
\t_status_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
\t_status_label.modulate = Color(0.65, 0.70, 0.78)
\t_status_label.add_theme_font_size_override("font_size", 11)
\tadd_child(_status_label)


func bind_server(server: Node) -> void:
\t_server = server
\tsync_server_state()


func sync_server_state() -> void:
\tif _server == null:
\t\treturn
\tvar active := bool(_server.call("is_hosting"))
\tvar url := str(_server.call("get_url"))
\tvar alts := PackedStringArray(_server.call("get_alt_urls")) if _server.has_method("get_alt_urls") else PackedStringArray()
\t_host_toggle.set_pressed_no_signal(active)
\t_url_edit.text = url
\t_copy_btn.disabled = not active
\tif active:
\t\tvar alt_txt := " (or %s)" % ", ".join(alts) if not alts.is_empty() else ""
\t\t_status_label.text = "Live at %s%s" % [url, alt_txt]
\telse:
\t\t_status_label.text = "Server stopped"
\t_status_label.modulate = Color(0.42, 0.88, 0.65) if active else Color(0.65, 0.70, 0.78)


func _on_host_toggled(enabled: bool) -> void:
\tif _server == null:
\t\treturn
\tif enabled:
\t\tvar res := _server.call("start_hosting") as Dictionary
\t\tif not res.get("ok", false):
\t\t\t_status_label.text = str(res.get("error", "Failed to start host"))
\t\t\t_status_label.modulate = Color(0.95, 0.45, 0.45)
\t\t\t_host_toggle.set_pressed_no_signal(false)
\t\t\treturn
\telse:
\t\t_server.call("stop_hosting")
\tsync_server_state()


func _on_copy_pressed() -> void:
\tif _url_edit.text.is_empty():
\t\treturn
\tDisplayServer.clipboard_set(_url_edit.text)
\t_status_label.text = "Copied URL to clipboard: %s" % _url_edit.text
\t_status_label.modulate = Color(0.96, 0.72, 0.25)
`;
