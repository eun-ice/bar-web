local h = dofile("tests/unit/barui-lua/harness.lua")
local OwnName = h.load("own-name.lua")

local OWN = { name = "Ann", baked = "Player" }

local function springOf(players)
	return {
		GetPlayerInfo = function(id)
			return players[id], true, false, id
		end,
	}
end

local function inLine(line)
	return OwnName.InLine(line, OWN.baked, OWN.name)
end

h.test("LuaUI is told the player's own name, and all else of the player as it is", function()
	local spring = springOf({ [0] = "Player" })
	OwnName.Install(spring, OWN)
	local name, active, spectator, team = spring.GetPlayerInfo(0)
	h.eq(name, "Ann")
	h.eq(active, true)
	h.eq(spectator, false)
	h.eq(team, 0)
end)

h.test("a player that is not there stays without a name", function()
	local spring = springOf({})
	OwnName.Install(spring, OWN)
	h.eq(spring.GetPlayerInfo(3), nil)
end)

h.test("a game with the player's name in it is left alone", function()
	local spring = springOf({})
	local before = spring.GetPlayerInfo
	OwnName.Install(spring, nil)
	h.eq(spring.GetPlayerInfo, before)
end)

h.test("what the engine prints about the player has the own name", function()
	h.eq(inLine("<Player> hello Player"), "<Ann> hello Player")
	h.eq(inLine("<Player> Allies: hello"), "<Ann> Allies: hello")
	h.eq(inLine("[f=0000030] [Player] hello"), "[f=0000030] [Ann] hello")
	h.eq(inLine("Player paused the game"), "Ann paused the game")
	h.eq(inLine("Player added point: here"), "Ann added point: here")
	h.eq(inLine("Player Player left the game:  normal quit"), "Player Ann left the game:  normal quit")
end)

h.test("a line that only has the word in it stays", function()
	h.eq(inLine("Player not found: Bob"), "Player not found: Bob")
	h.eq(inLine("> Player hello"), "> Player hello")
	h.eq(inLine("<Players> hello"), "<Players> hello")
end)

h.test("the handler's console lines have the own name", function()
	local heard
	local addConsoleLine = OwnName.InLines(OWN)(function(_, line, priority)
		heard = line .. priority
	end)
	addConsoleLine({}, "<Player> hi", 3)
	h.eq(heard, "<Ann> hi3")
end)

h.done()
