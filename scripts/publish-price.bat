@echo off
rem For the owner of the published site: updates the spot price (PLD) on GitHub.
rem Double-click, or let Windows run it with /quiet (see docs/04_publishing.md).
title Atlas SIN - spot price
cd /d "%~dp0.."
node scripts\publish_pld.mjs
set code=%errorlevel%
if /i not "%~1"=="/quiet" pause
exit /b %code%
