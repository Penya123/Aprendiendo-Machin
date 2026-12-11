{ pkgs ? import <nixpkgs> {} }:

pkgs.mkShell {
  packages = [ pkgs.nodejs_24 ];

  shellHook = ''
    export npm_config_cache="/tmp/deskathon-npm-cache"
  '';
}
