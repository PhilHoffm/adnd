export const registerSystemSettings = function() {

/**
   * Register initiative dice setting
   */
  game.settings.register("osric", "initiativeDiceFaces", {
    name: "SETTINGS.OsricInitiativeDiceFaces",
    hint: "SETTINGS.OsricInitiativeDiceFacesTT",
    scope: "world",
    config: true,
    default: 10,
    type: Number,
    onChange: initiativeDiceFaces => CONFIG.Combat.initiative.formula = "1d"+initiativeDiceFaces
  });

}