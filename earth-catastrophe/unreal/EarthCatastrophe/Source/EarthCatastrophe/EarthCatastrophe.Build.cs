// Earth: Catastrophe - primary game module. Deliberately almost empty: the bridge lives in
// Plugins/ECBridge so it can be dropped into other projects.
using UnrealBuildTool;

public class EarthCatastrophe : ModuleRules
{
	public EarthCatastrophe(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;

		PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine" });
	}
}
