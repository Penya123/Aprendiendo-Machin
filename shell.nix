{ pkgs ? import <nixpkgs> {}, withDatabaseTests ? false, withBrowserTests ? false }:

pkgs.mkShell {
  packages = [ pkgs.nodejs_24 ]
    ++ pkgs.lib.optionals withDatabaseTests [ pkgs.postgresql_17 ]
    ++ pkgs.lib.optionals withBrowserTests [ pkgs.firefox-devedition pkgs.geckodriver ];

  shellHook = ''
    export npm_config_cache="/tmp/deskathon-npm-cache"
    ${pkgs.lib.optionalString withBrowserTests ''
      export OUTLINE_FIREFOX_BINARY="${pkgs.firefox-devedition}/bin/firefox-devedition"
    ''}
  '';
}
