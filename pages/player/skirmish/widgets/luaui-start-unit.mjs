// Tells the game which commander the player starts with, as BAR's faction picker does. For a game
// from a snapshot that has another side baked in (snapshot/baked-setup.mjs).

export const START_UNIT_FILE = "web_start_unit.lua";
export const START_UNIT_PATH = `LuaUI/Widgets/${START_UNIT_FILE}`;

export const startUnitWidget = (unit) => `function widget:GetInfo()
  return {
    name = "Start unit",
    desc = "Tells the game the player's commander",
    author = "bar-web",
    license = "GNU GPL, v2 or later",
    layer = 0,
    enabled = true,
  }
end

function widget:Initialize()
  Spring.SendLuaRulesMsg("changeStartUnit" .. UnitDefNames[${JSON.stringify(unit)}].id)
end
`;
