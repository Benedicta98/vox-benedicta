// Earth: Catastrophe - editor target. WRITTEN BUT NEVER COMPILED (no Unreal Engine in the authoring environment).
using UnrealBuildTool;
using System.Collections.Generic;

public class EarthCatastropheEditorTarget : TargetRules
{
	public EarthCatastropheEditorTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Editor;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("EarthCatastrophe");
	}
}
