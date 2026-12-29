#!/bin/zsh
# Captures the AnnotateStep DOM (outerHTML of the whole step) in several UI states.
# Usage: annot_capture.sh <outdir>
OUT=$1; mkdir -p $OUT
IID=325edf67-9b4b-4a7d-9c44-d455187eee83
AB=agent-browser
$AB close --all >/dev/null 2>&1
$AB set viewport 1440 900 >/dev/null 2>&1
$AB open http://127.0.0.1:4173/ >/dev/null 2>&1; sleep 3
$AB snapshot -i >/dev/null 2>&1
$AB fill @e3 "dev@local.test" >/dev/null 2>&1
$AB fill @e4 "dev12345" >/dev/null 2>&1
$AB click @e5 >/dev/null 2>&1; sleep 5
$AB open "http://127.0.0.1:4173/inspections/$IID/workflow?step=2" >/dev/null 2>&1; sleep 10
dump() {
  $AB eval "document.querySelector('.annotate-viewer').parentElement.outerHTML" 2>/dev/null \
    | sed -E 's/(token|t)=[A-Za-z0-9._-]+/\1=X/g; s/blob:[^"\\]*/blob:X/g' > $OUT/$1.html
  $AB screenshot $OUT/$1.png >/dev/null 2>&1
}
btn() { $AB find role button click --name "$1" --exact >/dev/null 2>&1; sleep ${2:-2}; }
dump 01_initial
btn "Siguiente" 3; btn "Siguiente" 3
dump 02_next2
btn "Anterior" 3
dump 03_prev
btn "+" 1; btn "+" 1
dump 04_zoom
btn "x1.0" 1
btn "Ajustes de imagen" 1
dump 05_adjust
btn "Ajustes de imagen" 1
btn "Vista de cara de pala" 2
dump 06_blade_overlay
btn "Vista de cara de pala" 1
btn "B" 2
dump 07_filter_blade_B
btn "B" 2
btn "LE" 2
dump 08_filter_face_LE
btn "LE" 2
btn "Change vertical blade" 1
dump 09_change_blade
btn "Change vertical blade" 1
btn "Turbine information" 1
dump 10_turbine_info
btn "Edit" 2
dump 11_edit_popover
echo captured $(ls $OUT/*.html | wc -l)
