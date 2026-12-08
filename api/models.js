export default function handler(req, res) {
  const models = [
    {
      id: 'yovia-1',
      object: 'model',
      owned_by: 'yovia-ai',
      name: 'Yovia 1',
      description: 'نموذج Yovia AI المستقل والمدرب للعربية والشركات',
      context: '32k'
    },
    {
      id: 'yovia-1-pro',
      object: 'model',
      owned_by: 'yovia-ai',
      name: 'Yovia 1 Pro',
      description: 'إصدار الأعمال والبرمجة من Yovia AI',
      context: '32k'
    }
  ];
  return res.status(200).json({
    success: true,
    object: 'list',
    data: models
  });
}
