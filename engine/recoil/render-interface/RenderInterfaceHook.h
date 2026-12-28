// See RenderInterfaceHook.cpp. The engine's seam declares this weakly itself.
#pragma once

#include <cstdint>
#include <span>

void BarRenderInterfaceStart();
void BarRenderInterfaceHeightMapChanged(int x1, int z1, int x2, int z2);
bool BarRenderInterfaceDrawsWorld();
std::span<std::uint8_t> BarRenderInterfaceHeights();
void BarRenderInterfaceCopyHeights();
