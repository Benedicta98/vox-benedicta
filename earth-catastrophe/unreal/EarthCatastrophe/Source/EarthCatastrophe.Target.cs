// Earth: Catastrophe - game target. WRITTEN BUT NEVER COMPILED (no Unreal Engine in the authoring environment).
using UnrealBuildTool;
using System.Collections.Generic;

public class EarthCatastropheTarget : TargetRules
{
	public EarthCatastropheTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Game;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("EarthCatastrophe");
	}
}
