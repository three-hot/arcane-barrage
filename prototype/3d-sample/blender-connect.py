import addon_utils
import bpy
addon_utils.enable('blender_mcp_addon', default_set=False, persistent=True)
def connect_mcp():
    try:
        bpy.ops.blendermcp.start_server()
    except Exception as exc:
        print('MCP_START_ERROR:', exc)
    return None
bpy.app.timers.register(connect_mcp, first_interval=1.0)
