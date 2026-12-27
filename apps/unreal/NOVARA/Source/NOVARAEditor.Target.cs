using UnrealBuildTool;
using System.Collections.Generic;

public class NOVARAEditorTarget : TargetRules
{
    public NOVARAEditorTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.V5;
        ExtraModuleNames.Add("NOVARA");
    }
}
