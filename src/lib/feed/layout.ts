/**
 * One video of the feed: the text on the left, the picture on the right.
 *
 * Driven by the width of the row, not of the window. Narrow, the picture sits
 * beside the title only, and the takeaway takes the full width under both. From
 * 600px everything written stays in one column, and the last row absorbs what
 * is left when the picture is taller than the text.
 */
export const ROW_GRID =
  'grid grid-cols-[minmax(0,1fr)_116px] gap-x-md gap-y-sm @[600px]:grid-cols-[minmax(0,1fr)_256px] @[600px]:grid-rows-[auto_auto_auto_1fr] @[600px]:gap-x-xl';

export const ROW_THUMBNAIL = 'self-start @[600px]:col-start-2 @[600px]:row-span-full @[600px]:row-start-1';
