#import <AppKit/AppKit.h>
#import <Foundation/Foundation.h>
#import <PDFKit/PDFKit.h>
#import <Vision/Vision.h>

#include <math.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

typedef struct napi_env__* napi_env;
typedef struct napi_value__* napi_value;
typedef struct napi_callback_info__* napi_callback_info;
typedef int napi_status;
typedef napi_value (*napi_callback)(napi_env env, napi_callback_info info);

extern napi_status napi_get_cb_info(napi_env env, napi_callback_info info,
                                    size_t* argc, napi_value* argv,
                                    napi_value* this_arg, void** data);
extern napi_status napi_get_buffer_info(napi_env env, napi_value value,
                                        void** data, size_t* length);
extern napi_status napi_get_value_string_utf8(napi_env env, napi_value value,
                                              char* buf, size_t bufsize,
                                              size_t* result);
extern napi_status napi_get_undefined(napi_env env, napi_value* result);
extern napi_status napi_create_string_utf8(napi_env env, const char* str,
                                           size_t length, napi_value* result);
extern napi_status napi_create_function(napi_env env, const char* utf8name,
                                        size_t length, napi_callback cb,
                                        void* data, napi_value* result);
extern napi_status napi_set_named_property(napi_env env, napi_value object,
                                           const char* utf8name,
                                           napi_value value);

static const CGFloat kPdfRenderScale = 2.0;

static NSCharacterSet* TrimSet(void) {
  return [NSCharacterSet whitespaceAndNewlineCharacterSet];
}

static NSString* RecognizeImage(CGImageRef image) {
  if (image == NULL) return @"";

  VNRecognizeTextRequest* request = [[VNRecognizeTextRequest alloc] init];
  request.recognitionLevel = VNRequestTextRecognitionLevelAccurate;
  request.recognitionLanguages = @[ @"zh-Hans", @"zh-Hant", @"en-US" ];
  request.usesLanguageCorrection = YES;

  VNImageRequestHandler* handler =
      [[VNImageRequestHandler alloc] initWithCGImage:image options:@{}];
  NSError* error = nil;
  if (![handler performRequests:@[ request ] error:&error]) return @"";

  NSMutableArray<VNRecognizedTextObservation*>* observations =
      [NSMutableArray array];
  for (VNRecognizedTextObservation* observation in request.results) {
    if ([observation topCandidates:1].count > 0) {
      [observations addObject:observation];
    }
  }
  [observations
      sortUsingComparator:^NSComparisonResult(VNRecognizedTextObservation* a,
                                              VNRecognizedTextObservation* b) {
        CGRect left = a.boundingBox;
        CGRect right = b.boundingBox;
        if (fabs(CGRectGetMidY(left) - CGRectGetMidY(right)) > 0.01) {
          return CGRectGetMidY(left) > CGRectGetMidY(right) ? NSOrderedAscending
                                                            : NSOrderedDescending;
        }
        return CGRectGetMinX(left) < CGRectGetMinX(right) ? NSOrderedAscending
                                                          : NSOrderedDescending;
      }];

  NSMutableArray<NSString*>* lines = [NSMutableArray array];
  for (VNRecognizedTextObservation* observation in observations) {
    VNRecognizedText* text = [observation topCandidates:1].firstObject;
    NSString* value = [text.string stringByTrimmingCharactersInSet:TrimSet()];
    if (value.length > 0) [lines addObject:value];
  }
  return [lines componentsJoinedByString:@"\n"];
}

static CGImageRef CreateImageFromData(NSData* data) {
  NSImage* image = [[NSImage alloc] initWithData:data];
  if (image == nil) return NULL;
  CGImageRef cgImage = [image CGImageForProposedRect:NULL context:nil hints:nil];
  return cgImage == NULL ? NULL : CGImageRetain(cgImage);
}

static CGImageRef RenderPdfPage(PDFPage* page) {
  CGRect bounds = [page boundsForBox:kPDFDisplayBoxMediaBox];
  if (bounds.size.width <= 0 || bounds.size.height <= 0) return NULL;

  size_t width = (size_t)ceil(bounds.size.width * kPdfRenderScale);
  size_t height = (size_t)ceil(bounds.size.height * kPdfRenderScale);
  CGColorSpaceRef colorSpace = CGColorSpaceCreateDeviceRGB();
  CGContextRef context =
      CGBitmapContextCreate(NULL, width, height, 8, 0, colorSpace,
                            kCGImageAlphaPremultipliedLast |
                                kCGBitmapByteOrder32Big);
  CGColorSpaceRelease(colorSpace);
  if (context == NULL) return NULL;

  CGContextSetRGBFillColor(context, 1.0, 1.0, 1.0, 1.0);
  CGContextFillRect(context, CGRectMake(0, 0, width, height));
  CGContextScaleCTM(context, kPdfRenderScale, kPdfRenderScale);
  @try {
    [page drawWithBox:kPDFDisplayBoxMediaBox toContext:context];
  } @catch (NSException* exception) {
    CGContextRelease(context);
    return NULL;
  }

  CGImageRef image = CGBitmapContextCreateImage(context);
  CGContextRelease(context);
  return image;
}

static NSString* ExtractPdfText(NSData* data) {
  PDFDocument* document = [[PDFDocument alloc] initWithData:data];
  if (document == nil) return @"";

  NSMutableArray<NSString*>* pages = [NSMutableArray array];
  for (NSUInteger index = 0; index < document.pageCount; index += 1) {
    PDFPage* page = [document pageAtIndex:index];
    if (page == nil) continue;
    NSString* text =
        [[page string] stringByTrimmingCharactersInSet:TrimSet()];
    if (text.length > 0) {
      [pages addObject:text];
      continue;
    }
    CGImageRef rendered = RenderPdfPage(page);
    NSString* recognized = RecognizeImage(rendered);
    if (rendered != NULL) CGImageRelease(rendered);
    if (recognized.length > 0) [pages addObject:recognized];
  }
  return [pages componentsJoinedByString:@"\n\n"];
}

static napi_value ExtractText(napi_env env, napi_callback_info info) {
  size_t argc = 2;
  napi_value argv[2] = {NULL, NULL};
  void* bytes = NULL;
  size_t length = 0;
  char ext[16] = {0};
  size_t extLength = 0;

  napi_value undefined = NULL;
  napi_get_undefined(env, &undefined);
  if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != 0 || argc < 2) {
    return undefined;
  }
  if (napi_get_buffer_info(env, argv[0], &bytes, &length) != 0 ||
      bytes == NULL) {
    return undefined;
  }
  if (napi_get_value_string_utf8(env, argv[1], ext, sizeof(ext), &extLength) !=
      0) {
    return undefined;
  }

  NSData* data = [NSData dataWithBytes:bytes length:length];
  NSString* text = nil;
  if (strcmp(ext, "pdf") == 0) {
    text = ExtractPdfText(data);
  } else {
    CGImageRef image = CreateImageFromData(data);
    text = RecognizeImage(image);
    if (image != NULL) CGImageRelease(image);
  }

  napi_value result = NULL;
  const char* utf8 = text == nil ? "" : text.UTF8String;
  napi_create_string_utf8(env, utf8 == NULL ? "" : utf8, (size_t)-1, &result);
  return result;
}

__attribute__((visibility("default"))) napi_value napi_register_module_v1(
    napi_env env, napi_value exports) {
  napi_value fn = NULL;
  if (napi_create_function(env, "extractText", (size_t)-1, ExtractText, NULL,
                           &fn) == 0) {
    napi_set_named_property(env, exports, "extractText", fn);
  }
  return exports;
}
