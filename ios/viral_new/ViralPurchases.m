#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>
#import <StoreKit/StoreKit.h>

@interface ViralPurchases : RCTEventEmitter <RCTBridgeModule, SKProductsRequestDelegate, SKPaymentTransactionObserver>
@property(nonatomic, strong) NSDictionary<NSString *, SKProduct *> *products;
@property(nonatomic, strong) SKProductsRequest *request;
@property(nonatomic, copy) RCTPromiseResolveBlock productsResolve;
@property(nonatomic, copy) RCTPromiseRejectBlock productsReject;
@property(nonatomic, copy) RCTPromiseResolveBlock restoreResolve;
@property(nonatomic, copy) RCTPromiseRejectBlock restoreReject;
@property(nonatomic, strong) NSMutableArray *restored;
@property(nonatomic, assign) BOOL listening;
@end

@implementation ViralPurchases
RCT_EXPORT_MODULE(ViralPurchases)
+ (BOOL)requiresMainQueueSetup { return YES; }
- (dispatch_queue_t)methodQueue { return dispatch_get_main_queue(); }
- (instancetype)init { if ((self = [super init])) { [[SKPaymentQueue defaultQueue] addTransactionObserver:self]; } return self; }
- (NSArray<NSString *> *)supportedEvents { return @[@"ViralPurchaseUpdated", @"ViralPurchaseError"]; }
- (void)startObserving {
  self.listening = YES;
  for (SKPaymentTransaction *transaction in [SKPaymentQueue defaultQueue].transactions) {
    if (transaction.transactionState == SKPaymentTransactionStatePurchased || transaction.transactionState == SKPaymentTransactionStateRestored) [self sendEventWithName:@"ViralPurchaseUpdated" body:[self payload:transaction]];
  }
}
- (void)stopObserving { self.listening = NO; }
- (NSDictionary *)payload:(SKPaymentTransaction *)transaction {
  return @{@"store": @"ios", @"verificationData": transaction.originalTransaction.transactionIdentifier ?: transaction.transactionIdentifier ?: @"", @"productId": transaction.payment.productIdentifier ?: @"", @"accountToken": transaction.payment.applicationUsername ?: @""};
}
RCT_REMAP_METHOD(getProducts, getProductsResolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject) {
  if (self.productsResolve) { reject(@"busy", @"Product request already active", nil); return; }
  self.productsResolve = resolve; self.productsReject = reject;
  self.request = [[SKProductsRequest alloc] initWithProductIdentifiers:[NSSet setWithArray:@[@"viral_pro_monthly", @"viral_pro_yearly"]]];
  self.request.delegate = self; [self.request start];
}
- (void)productsRequest:(SKProductsRequest *)request didReceiveResponse:(SKProductsResponse *)response {
  NSMutableDictionary *products = [NSMutableDictionary dictionary]; NSMutableArray *items = [NSMutableArray array];
  for (SKProduct *product in response.products) {
    if (product.introductoryPrice != nil) continue; // No introductory offers or trials.
    products[product.productIdentifier] = product;
    NSNumberFormatter *formatter = [NSNumberFormatter new]; formatter.numberStyle = NSNumberFormatterCurrencyStyle; formatter.locale = product.priceLocale;
    [items addObject:@{@"id": product.productIdentifier, @"price": [formatter stringFromNumber:product.price] ?: @""}];
  }
  self.products = products;
  if (self.productsResolve) self.productsResolve(items);
  self.productsResolve = nil; self.productsReject = nil; self.request = nil;
}
- (void)request:(SKRequest *)request didFailWithError:(NSError *)error {
  if (self.productsReject) self.productsReject(@"store-error", error.localizedDescription, error);
  self.productsResolve = nil; self.productsReject = nil; self.request = nil;
}
RCT_REMAP_METHOD(purchase, purchaseProduct:(NSString *)productId accountToken:(NSString *)accountToken resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject) {
  SKProduct *product = self.products[productId];
  if (!product || ![SKPaymentQueue canMakePayments] || ![[NSUUID alloc] initWithUUIDString:accountToken]) { reject(@"unavailable", @"Purchases unavailable", nil); return; }
  SKMutablePayment *payment = [SKMutablePayment paymentWithProduct:product]; payment.applicationUsername = accountToken;
  [[SKPaymentQueue defaultQueue] addPayment:payment]; resolve(@YES);
}
RCT_REMAP_METHOD(getPurchases, getPurchasesResolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject) {
  if (self.restoreResolve) { reject(@"busy", @"Restore already active", nil); return; }
  self.restoreResolve = resolve; self.restoreReject = reject; self.restored = [NSMutableArray array];
  [[SKPaymentQueue defaultQueue] restoreCompletedTransactions];
}
- (void)paymentQueue:(SKPaymentQueue *)queue updatedTransactions:(NSArray<SKPaymentTransaction *> *)transactions {
  for (SKPaymentTransaction *transaction in transactions) {
    if (transaction.transactionState == SKPaymentTransactionStatePurchased || transaction.transactionState == SKPaymentTransactionStateRestored) {
      NSDictionary *payload = [self payload:transaction];
      if (transaction.transactionState == SKPaymentTransactionStateRestored && self.restored) [self.restored addObject:payload];
      if (self.listening) [self sendEventWithName:@"ViralPurchaseUpdated" body:payload];
    } else if (transaction.transactionState == SKPaymentTransactionStateFailed) {
      if (self.listening) [self sendEventWithName:@"ViralPurchaseError" body:@{@"code": transaction.error.code == SKErrorPaymentCancelled ? @"cancelled" : @"store-error", @"message": transaction.error.localizedDescription ?: @"Store error"}];
      [queue finishTransaction:transaction];
    }
  }
}
- (void)paymentQueueRestoreCompletedTransactionsFinished:(SKPaymentQueue *)queue {
  if (self.restoreResolve) self.restoreResolve(self.restored ?: @[]);
  self.restoreResolve = nil; self.restoreReject = nil; self.restored = nil;
}
- (void)paymentQueue:(SKPaymentQueue *)queue restoreCompletedTransactionsFailedWithError:(NSError *)error {
  if (self.restoreReject) self.restoreReject(@"store-error", error.localizedDescription, error);
  self.restoreResolve = nil; self.restoreReject = nil; self.restored = nil;
}
RCT_REMAP_METHOD(finish, finishData:(NSString *)verificationData resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject) {
  for (SKPaymentTransaction *transaction in [SKPaymentQueue defaultQueue].transactions) {
    if ((transaction.transactionState == SKPaymentTransactionStatePurchased || transaction.transactionState == SKPaymentTransactionStateRestored) && ([transaction.transactionIdentifier isEqualToString:verificationData] || [transaction.originalTransaction.transactionIdentifier isEqualToString:verificationData])) [[SKPaymentQueue defaultQueue] finishTransaction:transaction];
  }
  resolve(@YES);
}
- (void)invalidate {
  [[SKPaymentQueue defaultQueue] removeTransactionObserver:self]; [self.request cancel];
  [super invalidate];
}
@end
