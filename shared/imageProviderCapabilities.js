export function getImageProviderCapabilities(config = {}) {
  const type = String(config.type || '')
  // This adapter's multipart contract is verified for these models only.
  // A configured legacy/unknown model must never be silently replaced.
  const openAIReference = ['gpt-image-1', 'gpt-image-1.5'].includes(
    String(config.defaultModel || 'gpt-image-1'),
  )
  const template = String(config.requestTemplate || '')
  const hasTemplateToken = (token) => template.includes(`{{${token}}}`)
  if (type === 'http') {
    const imageToImage = hasTemplateToken('reference_image') || hasTemplateToken('reference_images_json')
    return {
      textToImage: true,
      imageToImage,
      inpaint: imageToImage && hasTemplateToken('mask_image'),
      identityReference: imageToImage,
      maxReferenceImages: hasTemplateToken('reference_images_json') ? 3 : imageToImage ? 1 : 0,
      controlImages: hasTemplateToken('control_images_json'),
    }
  }
  const capabilities = {
    minimax_image: {
      textToImage: true,
      imageToImage: false,
      inpaint: false,
      identityReference: false,
      controlImages: false,
    },
    openai_dalle: {
      textToImage: true,
      imageToImage: openAIReference,
      inpaint: openAIReference,
      identityReference: openAIReference,
      controlImages: false,
    },
    stability: {
      textToImage: true,
      imageToImage: true,
      inpaint: false,
      identityReference: true,
      controlImages: false,
    },
    sd_webui: {
      textToImage: true,
      imageToImage: true,
      inpaint: true,
      identityReference: true,
      controlImages: false,
    },
    comfyui: {
      textToImage: true,
      imageToImage: false,
      inpaint: false,
      identityReference: false,
      controlImages: false,
    },
  }[type] || {
    textToImage: false,
    imageToImage: false,
    inpaint: false,
    identityReference: false,
    controlImages: false,
  }
  return {
    ...capabilities,
    maxReferenceImages: capabilities.imageToImage ? (type === 'stability' ? 1 : 3) : 0,
  }
}
