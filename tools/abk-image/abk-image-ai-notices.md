# ABK Image Demo — background-removal dependencies

ABK Image downloads the selected model and runtime on demand. Inference is
performed in the browser; the input image is not submitted to an AI API.

- Transformers.js: Apache License 2.0, https://github.com/huggingface/transformers.js
- ORMBG ONNX model: Apache License 2.0, https://huggingface.co/onnx-community/ormbg-ONNX
- Original ORMBG model: Apache License 2.0, https://huggingface.co/schirrmacher/ormbg
- BiRefNet Lite ONNX: MIT, https://huggingface.co/onnx-community/BiRefNet_lite-ONNX
- IS-Net General ONNX: Apache 2.0, https://huggingface.co/skillsafe-ai/isnet-general-use
- U²-Net and U²-NetP ONNX: Apache 2.0, https://huggingface.co/skillsafe-ai/u2net and https://huggingface.co/skillsafe-ai/u2netp
- ONNX Runtime Web: MIT, https://github.com/microsoft/onnxruntime

Review the complete upstream license terms and attribution requirements before
redistributing or deploying this demo. Third-party model/runtime files are
downloaded separately; this file does not grant any additional rights.
