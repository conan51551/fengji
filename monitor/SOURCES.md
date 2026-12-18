# 图像检测来源与集成说明

按用户指定参考站 https://mxdhjf.top 的测谎提醒功能接入现有项目。

保留来源的检测文件与特征：
- vision.js：来自 https://mxdhjf.top/js/vision.js，负责 OpenCV 弹框、纹理和图标匹配。
- detection.js：来自 https://mxdhjf.top/js/detection.js，提供画面像素异常分析。
- data/dialog-title-signature.json：来自参考站对应 /data/ 路径。
- data/indicator-signature.json：来自参考站对应 /data/ 路径。
- vendor/opencv.js：来自参考站 /vendor/opencv/opencv.js；其构建标识为 OpenCV 5.0.0，许可证见 vendor/OPENCV-LICENSE.txt。

新增独立实现：controller.js、worker.js、gate.js，以及当前项目的入口、界面、共享窗口对接。

新增逻辑使用独立 Worker 分析，默认每秒 2 帧，最大分析宽度 1280；信号持续 600 ms 后确认，消失 1500 ms 后解除，黑屏持续 3 秒后提醒。单张截图测试只报告候选，不触发持续告警。检测停止不结束已有窗口共享。声音开启后，持续信号循环提示，可静音当前提醒。

未接入参考站经验 OCR、平台掉落跟踪及自动处理游戏验证功能。检测模块不填写、识别答案或提交测谎内容。特征匹配可能误报或漏报，不同版本和缩放下需要实际验证。

本项目不宣称拥有参考站代码与特征的版权，也不为其新增开源许可。参考站可访问的实现及素材归原权利人；对外再分发请确认相应授权。

v0.3 新增的 OCR 接入代码位于 ../ocr/controller.js 和 ../ocr/parsers.js，为本项目独立实现；Tesseract 数值识别资源取自参考站 vendor 目录，自托管加载。
