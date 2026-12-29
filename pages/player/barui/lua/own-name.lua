-- The player's own name in a game from a snapshot. The engine knows the player by the name that the
-- snapshot was taken with (player/snapshot/baked-setup.mjs), so LuaUI is told the own one: by
-- Spring.GetPlayerInfo, and in the lines that the engine prints about a player.

local OwnName = {}

-- What the engine prints before and after a player's name at the start of a line. Its lines are
-- told by what follows, since the snapshot's name is a word that others begin with too.
-- Ref: engine CGame::HandleChatMsg, CInMapDraw, NetCommands.cpp and MsgStrings.h
local FORMS = {
	{ "<", "> " },
	{ "[", "] " },
	{ "Player ", " left the game" },
	{ "Player ", " resigned from the game" },
	{ "Player ", " finished loading" },
	{ "Spectator ", " left the game" },
	{ "", " added point: " },
	{ "", " paused the game" },
	{ "", " unpaused the game" },
	{ "", " is lagging behind" },
}

local STAMP = "^%[f=%-?%d+%] "

local function startsWith(text, start)
	return text:sub(1, #start) == start
end

function OwnName.InLine(line, baked, name)
	local stamp = line:match(STAMP) or ""
	local text = line:sub(#stamp + 1)
	for _, form in ipairs(FORMS) do
		local before, after = form[1], form[2]
		if startsWith(text, before .. baked .. after) then
			return stamp .. before .. name .. text:sub(#before + #baked + 1)
		end
	end
	return line
end

-- own: {name, baked}, or nil where the engine has the player's name.
function OwnName.Install(spring, own)
	if not own then
		return
	end
	local getPlayerInfo = spring.GetPlayerInfo
	local function named(name, ...)
		return name == own.baked and own.name or name, ...
	end
	spring.GetPlayerInfo = function(...)
		return named(getPlayerInfo(...))
	end
end

-- For the handler's AddConsoleLine.
function OwnName.InLines(own)
	return function(method)
		return function(self, line, ...)
			if own and type(line) == "string" then
				line = OwnName.InLine(line, own.baked, own.name)
			end
			return method(self, line, ...)
		end
	end
end

return OwnName
