@echo off
rem 定时发布入口：由 Windows 计划任务每 30 分钟调用一次
cd /d "D:\Deepseek work\workplace\ru-zh-cards"
node scripts\auto-publish.mjs >> logs\auto-publish.log 2>&1
