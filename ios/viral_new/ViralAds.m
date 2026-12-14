#import <React/RCTBridgeModule.h>
#import <React/RCTViewManager.h>
#import <React/RCTUtils.h>
#import <GoogleMobileAds/GoogleMobileAds.h>
#import <UserMessagingPlatform/UserMessagingPlatform.h>

static BOOL ViralAdsAllowed=NO,ViralAdsInitialized=NO,ViralConsentChecked=NO,ViralAdsPreparing=NO;
static NSMutableArray *ViralAdsWaiters;
static NSInteger ViralLastAge=-1;
static BOOL ViralAdTesting(void) {
#if DEBUG
 return YES;
#else
 return NO;
#endif
}
static BOOL ViralAdConfigured(void) { if(ViralAdTesting())return YES; NSDictionary *info=NSBundle.mainBundle.infoDictionary;NSString *app=info[@"GADApplicationIdentifier"],*unit=info[@"ViralAdMobNativeID"];return [info[@"ViralAdMobEnabled"] boolValue]&&[app hasPrefix:@"ca-app-pub-"]&&![app hasPrefix:@"ca-app-pub-3940256099942544"]&&[unit hasPrefix:@"ca-app-pub-"]&&[unit containsString:@"/"]; }
static NSString *ViralAdUnit(void){return ViralAdTesting()?@"ca-app-pub-3940256099942544/3986624511":NSBundle.mainBundle.infoDictionary[@"ViralAdMobNativeID"];}
static NSDictionary *ViralAdStatus(void){return @{@"canRequestAds":@(ViralAdsAllowed),@"privacyRequired":@(UMPConsentInformation.sharedInstance.privacyOptionsRequirementStatus==UMPPrivacyOptionsRequirementStatusRequired)};}
static void ViralAdFinish(void){ViralAdsPreparing=NO;for(RCTPromiseResolveBlock resolve in ViralAdsWaiters)resolve(ViralAdStatus());[ViralAdsWaiters removeAllObjects];}
static void ViralAdInitialize(void){if(!ViralAdsAllowed||ViralAdsInitialized){ViralAdFinish();return;}[GADMobileAds.sharedInstance startWithCompletionHandler:^(GADInitializationStatus *status){ViralAdsInitialized=YES;ViralAdFinish();}];}
@interface ViralAds : NSObject<RCTBridgeModule>
@end
@implementation ViralAds
RCT_EXPORT_MODULE(ViralAds)
+(BOOL)requiresMainQueueSetup{return YES;}
-(dispatch_queue_t)methodQueue{return dispatch_get_main_queue();}
-(NSDictionary*)constantsToExport{return @{@"configured":@(ViralAdConfigured()),@"testing":@(ViralAdTesting())};}
RCT_EXPORT_METHOD(prepare:(BOOL)underAge resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject){
 if(!ViralAdConfigured()){resolve(ViralAdStatus());return;}if(!ViralAdsWaiters)ViralAdsWaiters=[NSMutableArray array];[ViralAdsWaiters addObject:[resolve copy]];if(ViralAdsPreparing)return;ViralAdsPreparing=YES;
 if(ViralLastAge!=(NSInteger)underAge){ViralConsentChecked=NO;ViralLastAge=(NSInteger)underAge;}
  GADMobileAds.sharedInstance.requestConfiguration.maxAdContentRating=GADMaxAdContentRatingTeen;
 GADMobileAds.sharedInstance.requestConfiguration.tagForUnderAgeOfConsent=@(underAge);
 if(ViralAdTesting()){ViralAdsAllowed=YES;ViralAdInitialize();return;}
 if(ViralConsentChecked){ViralAdsAllowed=UMPConsentInformation.sharedInstance.canRequestAds;ViralAdInitialize();return;}
 UMPRequestParameters *parameters=[[UMPRequestParameters alloc]init];parameters.tagForUnderAgeOfConsent=underAge;
 [UMPConsentInformation.sharedInstance requestConsentInfoUpdateWithParameters:parameters completionHandler:^(NSError *error){
  if(error){ViralConsentChecked=YES;ViralAdsAllowed=UMPConsentInformation.sharedInstance.canRequestAds;ViralAdInitialize();return;}
  [UMPConsentForm loadAndPresentIfRequiredFromViewController:RCTPresentedViewController() completionHandler:^(NSError *formError){ViralConsentChecked=YES;ViralAdsAllowed=UMPConsentInformation.sharedInstance.canRequestAds;ViralAdInitialize();}];
 }];
}
RCT_EXPORT_METHOD(privacyStatus:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject){resolve(ViralAdStatus());}
RCT_EXPORT_METHOD(privacyOptions:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject){[UMPConsentForm presentPrivacyOptionsFormFromViewController:RCTPresentedViewController() completionHandler:^(NSError *error){ViralAdsAllowed=UMPConsentInformation.sharedInstance.canRequestAds;if(error)reject(@"privacy-unavailable",error.localizedDescription,error);else resolve(ViralAdStatus());}];}
@end

@interface ViralNativeAdCard:UIView<GADNativeAdLoaderDelegate,GADNativeAdDelegate>
@property(nonatomic,copy)RCTDirectEventBlock onAdLoaded;
@property(nonatomic,copy)RCTDirectEventBlock onAdFailed;
@property(nonatomic,copy)RCTDirectEventBlock onAdInteraction;
@property(nonatomic,copy)NSString *adLabel;
@property(nonatomic,assign)CGFloat cardWidth;
@property(nonatomic,assign)BOOL enabled;
@property(nonatomic,assign)BOOL requested;
@property(nonatomic,strong)GADAdLoader *loader;
@property(nonatomic,strong)GADNativeAd *ad;
@property(nonatomic,strong)GADNativeAdView *adView;
@property(nonatomic,strong)UIStackView *stack;
@property(nonatomic,strong)UILabel *attribution;
@end
@implementation ViralNativeAdCard
-(instancetype)initWithFrame:(CGRect)frame{if((self=[super initWithFrame:frame])){_adLabel=@"Ad";_cardWidth=UIScreen.mainScreen.bounds.size.width;self.clipsToBounds=YES;}return self;}
-(void)setEnabled:(BOOL)enabled{_enabled=enabled;if(enabled)[self loadAd];else{self.loader.delegate=nil;self.loader=nil;self.ad=nil;[self.adView removeFromSuperview];self.adView=nil;self.requested=NO;}}
-(void)setAdLabel:(NSString*)value{_adLabel=[value copy];self.attribution.text=value;}
-(void)didMoveToWindow{[super didMoveToWindow];if(self.window&&self.enabled)[self loadAd];}
-(void)loadAd{if(!self.window||!self.enabled||self.requested||!ViralAdConfigured()||!ViralAdsAllowed||!ViralAdsInitialized)return;self.requested=YES;
 GADNativeAdMediaAdLoaderOptions *media=[[GADNativeAdMediaAdLoaderOptions alloc]init];media.mediaAspectRatio=GADMediaAspectRatioLandscape;
 GADVideoOptions *video=[[GADVideoOptions alloc]init];video.startMuted=YES;
 self.loader=[[GADAdLoader alloc]initWithAdUnitID:ViralAdUnit() rootViewController:RCTPresentedViewController() adTypes:@[GADAdLoaderAdTypeNative] options:@[media,video]];self.loader.delegate=self;
 GADRequest *request=[GADRequest request];GADExtras *extras=[[GADExtras alloc]init];extras.additionalParameters=@{@"npa":@"1"};[request registerAdNetworkExtras:extras];[self.loader loadRequest:request];
}
-(UILabel*)label:(CGFloat)size color:(UIColor*)color{UILabel *label=[[UILabel alloc]init];label.font=[UIFont systemFontOfSize:size];label.textColor=color;label.numberOfLines=0;return label;}
-(void)adLoader:(GADAdLoader*)loader didReceiveNativeAd:(GADNativeAd*)ad{if(!self.enabled)return;self.ad=ad;ad.delegate=self;[self.adView removeFromSuperview];
 UIColor *foreground=[UIColor colorWithRed:215/255.0 green:219/255.0 blue:240/255.0 alpha:1],*muted=[UIColor colorWithRed:156/255.0 green:163/255.0 blue:194/255.0 alpha:1];
 self.adView=[[GADNativeAdView alloc]init];self.adView.backgroundColor=[UIColor colorWithRed:16/255.0 green:18/255.0 blue:24/255.0 alpha:1];[self addSubview:self.adView];
 self.stack=[[UIStackView alloc]init];self.stack.axis=UILayoutConstraintAxisVertical;self.stack.spacing=8;self.stack.layoutMargins=UIEdgeInsetsMake(16,16,16,16);self.stack.layoutMarginsRelativeArrangement=YES;self.stack.translatesAutoresizingMaskIntoConstraints=NO;[self.adView addSubview:self.stack];[NSLayoutConstraint activateConstraints:@[[self.stack.leadingAnchor constraintEqualToAnchor:self.adView.leadingAnchor],[self.stack.trailingAnchor constraintEqualToAnchor:self.adView.trailingAnchor],[self.stack.topAnchor constraintEqualToAnchor:self.adView.topAnchor],[self.stack.bottomAnchor constraintEqualToAnchor:self.adView.bottomAnchor]]];
 UIStackView *header=[[UIStackView alloc]init];header.axis=UILayoutConstraintAxisHorizontal;header.spacing=10;header.alignment=UIStackViewAlignmentCenter;header.layoutMargins=UIEdgeInsetsMake(0,0,0,28);header.layoutMarginsRelativeArrangement=YES;
 if(ad.icon){UIImageView *icon=[[UIImageView alloc]initWithImage:ad.icon.image];icon.contentMode=UIViewContentModeScaleAspectFit;[icon.widthAnchor constraintEqualToConstant:36].active=YES;[icon.heightAnchor constraintEqualToConstant:36].active=YES;[header addArrangedSubview:icon];self.adView.iconView=icon;}
 UIStackView *brand=[[UIStackView alloc]init];brand.axis=UILayoutConstraintAxisVertical;brand.spacing=3;UILabel *name=[self label:13 color:foreground];name.text=ad.advertiser?:ad.store;name.hidden=!name.text.length;[brand addArrangedSubview:name];self.adView.advertiserView=name;self.attribution=[self label:11 color:muted];self.attribution.text=self.adLabel;[brand addArrangedSubview:self.attribution];[header addArrangedSubview:brand];[self.stack addArrangedSubview:header];
 UILabel *title=[self label:15 color:UIColor.whiteColor];title.font=[UIFont boldSystemFontOfSize:15];title.text=ad.headline;title.numberOfLines=2;[self.stack addArrangedSubview:title];self.adView.headlineView=title;
 UILabel *body=[self label:13 color:foreground];body.text=ad.body;body.numberOfLines=3;body.hidden=!ad.body.length;[self.stack addArrangedSubview:body];self.adView.bodyView=body;
 GADMediaView *mediaView=[[GADMediaView alloc]init];mediaView.contentMode=UIViewContentModeScaleAspectFit;mediaView.layer.cornerRadius=16;mediaView.clipsToBounds=YES;[mediaView.heightAnchor constraintEqualToAnchor:mediaView.widthAnchor multiplier:9.0/16.0].active=YES;[self.stack addArrangedSubview:mediaView];self.adView.mediaView=mediaView;mediaView.mediaContent=ad.mediaContent;
 UILabel *action=[self label:13 color:UIColor.whiteColor];action.text=ad.callToAction;action.textAlignment=NSTextAlignmentCenter;action.backgroundColor=[UIColor colorWithRed:36/255.0 green:38/255.0 blue:51/255.0 alpha:1];action.hidden=!ad.callToAction.length;[action.heightAnchor constraintGreaterThanOrEqualToConstant:44].active=YES;action.userInteractionEnabled=NO;action.layer.cornerRadius=8;action.layer.borderWidth=1;action.layer.borderColor=[UIColor colorWithRed:53/255.0 green:56/255.0 blue:72/255.0 alpha:1].CGColor;action.clipsToBounds=YES;[self.stack addArrangedSubview:action];self.adView.callToActionView=action;
 GADAdChoicesView *choices=[[GADAdChoicesView alloc]init];choices.translatesAutoresizingMaskIntoConstraints=NO;[self.adView addSubview:choices];self.adView.adChoicesView=choices;[NSLayoutConstraint activateConstraints:@[[choices.topAnchor constraintEqualToAnchor:self.adView.topAnchor constant:8],[choices.trailingAnchor constraintEqualToAnchor:self.adView.trailingAnchor constant:-8],[choices.widthAnchor constraintEqualToConstant:24],[choices.heightAnchor constraintEqualToConstant:24]]];
 self.adView.nativeAd=ad;
 CGFloat width=self.cardWidth>0?self.cardWidth:UIScreen.mainScreen.bounds.size.width;
 CGSize size=[self.adView systemLayoutSizeFittingSize:CGSizeMake(width,UILayoutFittingCompressedSize.height) withHorizontalFittingPriority:UILayoutPriorityRequired verticalFittingPriority:UILayoutPriorityFittingSizeLevel];self.adView.frame=CGRectMake(0,0,width,size.height);if(self.onAdLoaded)self.onAdLoaded(@{@"height":@(size.height)});
}
-(void)layoutSubviews{[super layoutSubviews];self.adView.frame=self.bounds;}
-(void)adLoader:(GADAdLoader*)loader didFailToReceiveAdWithError:(NSError*)error{if(self.onAdFailed)self.onAdFailed(@{@"code":@(error.code)});}
-(void)nativeAdWillPresentScreen:(GADNativeAd*)nativeAd{if(self.onAdInteraction)self.onAdInteraction(@{});}
-(void)dealloc{self.loader.delegate=nil;self.ad.delegate=nil;}
@end
@interface ViralNativeAdManager:RCTViewManager
@end
@implementation ViralNativeAdManager
RCT_EXPORT_MODULE(ViralNativeAd)
+(BOOL)requiresMainQueueSetup{return YES;}
-(UIView*)view{return [[ViralNativeAdCard alloc]init];}
RCT_EXPORT_VIEW_PROPERTY(enabled,BOOL)
RCT_EXPORT_VIEW_PROPERTY(cardWidth,CGFloat)
RCT_EXPORT_VIEW_PROPERTY(adLabel,NSString)
RCT_EXPORT_VIEW_PROPERTY(onAdLoaded,RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onAdFailed,RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onAdInteraction,RCTDirectEventBlock)
@end
