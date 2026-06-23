import data from './placeholder-images.json';

export type ImagePlaceholder = {
  id: string;
  description: string;
  imageUrl: string;
  imageHint: string;
};

// Đảm bảo PlaceHolderImages luôn là một mảng để tránh lỗi .find() trên đối tượng undefined
export const PlaceHolderImages: ImagePlaceholder[] = Array.isArray(data?.placeholderImages) 
  ? data.placeholderImages 
  : [];
