// ECBridge - runtime module. Engine modules only: HTTP, Json, ProceduralMeshComponent, CinematicCamera, UMG.
// WRITTEN BUT NEVER COMPILED (no Unreal Engine in the authoring environment).
using UnrealBuildTool;

public class ECBridge : ModuleRules
{
	public ECBridge(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		bUseUnity = false; // every file must compile on its own

		PublicDependencyModuleNames.AddRange(new string[]
		{
			"Core", "CoreUObject", "Engine", "InputCore", "CinematicCamera", "ProceduralMeshComponent", "UMG"
		});

		PrivateDependencyModuleNames.AddRange(new string[]
		{
			"HTTP", "Json", "Slate", "SlateCore"
		});
	}
}
