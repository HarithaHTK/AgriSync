// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get appName => 'AgriSync';

  @override
  String get tryAgain => 'Try again';

  @override
  String get notNow => 'Not now';

  @override
  String get loading => 'Loading';

  @override
  String get chooseDate => 'Choose a date';

  @override
  String optionalField({required String label}) {
    return '$label (optional)';
  }

  @override
  String money({required String amount}) {
    return 'Rs. $amount';
  }

  @override
  String quantityWithUnit({required String quantity, required String unit}) {
    return '$quantity $unit';
  }

  @override
  String pricePerUnit({required String price, required String unit}) {
    return '$price per $unit';
  }

  @override
  String get failureConnection =>
      'Can\'t reach the server. Check your connection and try again.';

  @override
  String get failureInvalid => 'Check what you entered and try again.';

  @override
  String get failureSignedOut => 'Sign in to continue.';

  @override
  String get failureNotAllowed => 'You don\'t have access to this.';

  @override
  String get failureNotFound => 'This is no longer available.';

  @override
  String get failureConflict => 'This has changed. Check it and try again.';

  @override
  String get failureServer => 'Something went wrong. Try again.';

  @override
  String get close => 'Close';

  @override
  String get signInTitle => 'Sign in to AgriSync';

  @override
  String get emailLabel => 'Email';

  @override
  String get passwordLabel => 'Password';

  @override
  String get continueAction => 'Continue';

  @override
  String get showPassword => 'Show password';

  @override
  String get hidePassword => 'Hide password';

  @override
  String get forgotPassword => 'Forgot password?';

  @override
  String get forgotPasswordTitle => 'Forgot your password?';

  @override
  String get forgotPasswordBody =>
      'An AgriSync admin can reset it for you. Ask them, then sign in with the new password.';

  @override
  String get signOut => 'Sign out';

  @override
  String get brandTagline => 'From farm to buyer, in sync';

  @override
  String brandDescription({required String audience}) {
    return 'A demand-driven agricultural supply chain platform connecting $audience in one place.';
  }

  @override
  String get brandAudience => 'growers and buyers';

  @override
  String get emailHint => 'Your email';

  @override
  String get passwordHint => 'Your password';

  @override
  String get signUpTitle => 'Sign up to AgriSync';

  @override
  String get noAccount => 'Don\'t have an account?';

  @override
  String get signUpLink => 'Sign up';

  @override
  String get haveAccount => 'Already have an account?';

  @override
  String get signInLink => 'Sign in';

  @override
  String get accountTypeQuestion => 'What best describes you?';

  @override
  String get accountBuyer => 'Buyer';

  @override
  String get accountBuyerHint => 'I want to buy produce';

  @override
  String get accountSeller => 'Seller';

  @override
  String get accountSellerHint => 'I want to sell produce';

  @override
  String get accountSupplier => 'Supplier';

  @override
  String get accountSupplierHint => 'I grow or produce goods';

  @override
  String get firstNameLabel => 'First name';

  @override
  String get lastNameLabel => 'Last name';

  @override
  String get confirmPasswordLabel => 'Confirm password';

  @override
  String get confirmPasswordHint => 'Confirm your password';

  @override
  String get agreeTo => 'I agree to the';

  @override
  String get privacyPolicy => 'Privacy Policy';

  @override
  String get privacyUnavailable =>
      'The Privacy Policy page isn\'t available yet.';

  @override
  String get chooseAccountType =>
      'Choose whether you are a buyer, seller or supplier.';

  @override
  String get agreeRequired => 'Please agree to the Privacy Policy.';

  @override
  String get navHome => 'Home';

  @override
  String get navMarket => 'Market';

  @override
  String get navProduce => 'My produce';

  @override
  String get navDemands => 'Demands';

  @override
  String get navOrders => 'Orders';

  @override
  String get navStocks => 'My stocks';

  @override
  String get navMore => 'More';

  @override
  String get navRequests => 'My requests';

  @override
  String get navOffers => 'My offers';

  @override
  String get navLocations => 'Locations';

  @override
  String get navProfile => 'Profile';

  @override
  String get signOutTitle => 'Sign out?';

  @override
  String get signOutFact =>
      'You\'ll need your email and password to sign in again.';

  @override
  String get adminUsePortal => 'Admin work is done on the web portal.';

  @override
  String get accountType => 'Account type';

  @override
  String get accountAdmin => 'Admin';

  @override
  String get saveChanges => 'Save changes';

  @override
  String get profileSaved => 'Profile saved';

  @override
  String get emailChangeNeedsPassword => 'Needed to change your email.';

  @override
  String get changePassword => 'Change password';

  @override
  String get currentPasswordLabel => 'Current password';

  @override
  String get newPasswordLabel => 'New password';

  @override
  String get confirmNewPasswordLabel => 'Confirm new password';

  @override
  String get newPasswordHint => 'At least 8 characters';

  @override
  String get passwordChanged =>
      'Password changed. Your other devices are signed out.';

  @override
  String notInAppYet({required String name}) {
    return '$name isn\'t in the app yet. Use the web portal for now.';
  }

  @override
  String dateRange({required String start, required String end}) {
    return '$start to $end';
  }

  @override
  String get searchByProduct => 'Search by product';

  @override
  String get clearSearch => 'Clear search';

  @override
  String get marketEmpty =>
      'Nothing needs supply right now. New needs appear here.';

  @override
  String marketNoMatch({required String query}) {
    return 'Nothing matching \"$query\" needs supply right now.';
  }

  @override
  String stillNeeded({required String quantity}) {
    return '$quantity still needed';
  }

  @override
  String posterNeedsBy({required String name, required String when}) {
    return '$name, needed $when';
  }

  @override
  String get requestAwaitingReview => 'Awaiting review';

  @override
  String get needGone => 'This is no longer on the market.';

  @override
  String get backToMarket => 'Back to Market';

  @override
  String get requestToSupply => 'Request to supply';

  @override
  String arrangedOf({required String arranged, required String total}) {
    return '$arranged of $total arranged';
  }

  @override
  String get neededLabel => 'Needed';

  @override
  String get postedByLabel => 'Posted by';

  @override
  String get categoryLabel => 'Category';

  @override
  String get notesLabel => 'Notes';

  @override
  String get portionsTitle => 'Portions';

  @override
  String get yourRequests => 'Your requests';

  @override
  String requestSummary({
    required String quantity,
    required String price,
    required String day,
  }) {
    return '$quantity at $price, on $day';
  }

  @override
  String get buyersViewOnly =>
      'Buyer accounts can look, but can\'t offer to supply.';

  @override
  String get withdrawToChange =>
      'To change your request, withdraw it in My requests first.';

  @override
  String get nothingLeftToRequest => 'Nothing is left to request here.';

  @override
  String get sendRequest => 'Send request';

  @override
  String get requestSent => 'Request sent';

  @override
  String posterNeeds({
    required String name,
    required String quantity,
    required String when,
  }) {
    return '$name needs $quantity, $when';
  }

  @override
  String get portionQuestion => 'Which portion can you supply?';

  @override
  String get choosePortion => 'Choose which portion you\'d supply.';

  @override
  String get quantityLabel => 'Quantity';

  @override
  String get enterSupplyQuantity => 'Enter how much you can supply.';

  @override
  String get yourPriceLabel => 'Your price';

  @override
  String get enterPrice => 'Enter your price.';

  @override
  String rupeesPerUnit({required String unit}) {
    return 'Rs. per $unit';
  }

  @override
  String get deliveryDayLabel => 'Delivery day';

  @override
  String get moreDetails => 'More details';

  @override
  String get messageLabel => 'Message';

  @override
  String get buyerReviews =>
      'The buyer reviews your request. If they accept, it becomes an order for you.';

  @override
  String get orderOwnerReviews =>
      'They review your request. If they accept, you\'re added to their order as a supplier.';

  @override
  String get requestAccepted => 'Accepted';

  @override
  String get requestRejected => 'Rejected';

  @override
  String get requestWithdrawn => 'Withdrawn';

  @override
  String get requestCancelled => 'Cancelled';

  @override
  String quantityAtPrice({required String quantity, required String price}) {
    return '$quantity at $price';
  }

  @override
  String youSupply({required String amount}) {
    return 'Supply $amount';
  }

  @override
  String youBuy({required String amount}) {
    return 'Buy $amount';
  }

  @override
  String toOnDay({required String name, required String day}) {
    return 'To $name, on $day';
  }

  @override
  String fromOnDay({required String name, required String day}) {
    return 'From $name, on $day';
  }

  @override
  String get requestsEmpty =>
      'No requests yet. Requests you send from Market appear here.';

  @override
  String get openMarket => 'Open Market';

  @override
  String get requestGone => 'This request is no longer available.';

  @override
  String get backToRequests => 'Back to My requests';

  @override
  String get withdrawRequest => 'Withdraw request';

  @override
  String get withdrawTitle => 'Withdraw this request?';

  @override
  String withdrawSupplyFact({
    required String quantity,
    required String product,
    required String name,
    required String price,
    required String day,
  }) {
    return 'Your offer to supply $quantity of $product to $name at $price, on $day, will be withdrawn.';
  }

  @override
  String withdrawOfferFact({
    required String quantity,
    required String product,
    required String name,
    required String price,
    required String day,
  }) {
    return 'Your request to buy $quantity of $product from $name at $price, on $day, will be withdrawn.';
  }

  @override
  String get requestWithdrawnDone => 'Request withdrawn';

  @override
  String get toLabel => 'To';

  @override
  String get fromLabel => 'From';

  @override
  String get portionDueLabel => 'Portion needed';

  @override
  String get onTheOrderLabel => 'On the order';

  @override
  String get sentLabel => 'Sent';

  @override
  String get reasonLabel => 'Reason given';

  @override
  String get yourMessageLabel => 'Your message';

  @override
  String get piecePending => 'Pending';

  @override
  String get pieceConfirmed => 'Confirmed';

  @override
  String get pieceReceived => 'Received';

  @override
  String get acceptedOntoOrder => 'You\'re a supplier on their order.';

  @override
  String get acceptedAsOrder =>
      'Added to the buyer\'s supplies. It\'s now one of your orders.';

  @override
  String get acceptedIntoSupplies => 'Added to your supplies.';

  @override
  String get acceptedIntoOrder => 'Added to your order.';

  @override
  String get acceptedIntoStock => 'Bought for your stock.';

  @override
  String get theyRejected => 'They rejected this request.';

  @override
  String get youWithdrew => 'You withdrew this request.';

  @override
  String get cancelledOrderClosed =>
      'They removed the post, or the order closed.';

  @override
  String get cancelledNotShared =>
      'The buyer removed the post or stopped sharing it.';

  @override
  String get cancelledDemandGone => 'The buyer withdrew the demand.';

  @override
  String get cancelledGeneric => 'This request was cancelled.';

  @override
  String get postSinceClosed => 'The post has since closed.';

  @override
  String get cropFailed => 'Crop failed';

  @override
  String get cropFailedHelp =>
      'The farmer\'s crop failed. Cancel, or find this elsewhere.';

  @override
  String get harvestShort => 'Harvest short';

  @override
  String get harvestShortHelp =>
      'The harvest came in below what was sold. Agree what will be delivered, or find the rest elsewhere.';

  @override
  String get dealAtRisk => 'At risk';

  @override
  String get dealAtRiskHelp => 'This deal is at risk. Check with them.';

  @override
  String get clearDate => 'Clear date';

  @override
  String get cropPlanned => 'Planned';

  @override
  String get cropPlanted => 'Planted';

  @override
  String get cropGrowing => 'Growing';

  @override
  String get cropHarvested => 'Harvested';

  @override
  String get cropFailedStatus => 'Failed';

  @override
  String get soldCropFailed => 'Sold, crop failed';

  @override
  String cropRiskHelp({required String quantity}) {
    return '$quantity was sold before harvest. Cancel those orders or find it elsewhere.';
  }

  @override
  String get produceEmpty => 'No crops yet. Add what you expect to grow.';

  @override
  String get addCrop => 'Add crop';

  @override
  String quantityExpected({required String quantity}) {
    return '$quantity expected';
  }

  @override
  String quantityHarvested({required String quantity}) {
    return '$quantity harvested';
  }

  @override
  String harvestOn({required String when}) {
    return 'Harvest $when';
  }

  @override
  String harvestedOn({required String day}) {
    return 'Harvested $day';
  }

  @override
  String get cropGone => 'This crop is no longer in your list.';

  @override
  String get backToProduce => 'Back to My produce';

  @override
  String get updateCrop => 'Update crop';

  @override
  String get expectedLabel => 'Expected';

  @override
  String get harvestedLabel => 'Harvested';

  @override
  String get soldBeforeHarvestLabel => 'Sold before harvest';

  @override
  String get plantingLabel => 'Planting day';

  @override
  String get harvestLabel => 'Harvest';

  @override
  String get harvestedOnLabel => 'Harvested on';

  @override
  String get plantedOnLabel => 'Planted on';

  @override
  String get fieldLabel => 'Field or plot';

  @override
  String get stockLotLabel => 'Stock lot';

  @override
  String get onTheMarket => 'On the market';

  @override
  String offerSummary({
    required String available,
    required String price,
    required String taken,
  }) {
    return '$available left at $price, $taken taken';
  }

  @override
  String requestsAwaitingYou({required int count}) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count requests awaiting you',
      one: '1 request awaiting you',
    );
    return '$_temp0';
  }

  @override
  String get cropIsHarvested =>
      'This crop is harvested. Its stock is under My stocks.';

  @override
  String get productLabel => 'Product';

  @override
  String get unitLabel => 'Unit';

  @override
  String get expectedHarvestLabel => 'Expected harvest';

  @override
  String get harvestFromLabel => 'Harvest from';

  @override
  String get harvestUntilLabel => 'Harvest until';

  @override
  String get enterProduct => 'Enter the product.';

  @override
  String get enterExpected => 'Enter how much you expect to harvest.';

  @override
  String get chooseHarvestDay => 'Choose when you expect to harvest.';

  @override
  String get cropAdded => 'Crop added';

  @override
  String cropNow({required String status}) {
    return 'Now: $status';
  }

  @override
  String get harvestedQuantityLabel => 'How much you harvested';

  @override
  String get noteLabel => 'Note';

  @override
  String get saveStatus => 'Save status';

  @override
  String get recordHarvest => 'Record harvest';

  @override
  String get enterHarvested => 'Enter how much you harvested.';

  @override
  String get harvestFact =>
      'It goes into My stocks as a new lot, ready for its quality check. This can\'t be undone.';

  @override
  String harvestSoldFact({required String quantity}) {
    return '$quantity was sold before harvest. Its offers close and those orders are filled from the lot.';
  }

  @override
  String get shortHarvestTitle => 'Record a short harvest?';

  @override
  String get cropUpdated => 'Crop updated';

  @override
  String harvestRecorded({required String lot}) {
    return 'Harvest recorded as lot $lot';
  }

  @override
  String get markFailedTitle => 'Mark this crop as failed?';

  @override
  String markFailedFact({required String product}) {
    return '$product will show as failed.';
  }

  @override
  String get markFailedOffers =>
      'Its offers on the market close and pending requests are cancelled.';

  @override
  String markFailedSold({required String quantity}) {
    return '$quantity already sold stays as orders. Fill them from other stock or cancel them.';
  }

  @override
  String get markFailed => 'Mark as failed';

  @override
  String get whoCanSeeIt => 'Who can see it';

  @override
  String get audienceBuyers => 'Buyers';

  @override
  String get audienceSellers => 'Sellers';

  @override
  String get audienceSuppliers => 'Suppliers';

  @override
  String get chooseAudience =>
      'Tick at least one: buyers, sellers or suppliers.';

  @override
  String get offerNotOnMarket => 'Not on market';

  @override
  String get offerClosed => 'Closed';

  @override
  String get offerSoldOut => 'Sold out';

  @override
  String get offerExpired => 'Expired';

  @override
  String fromDay({required String day}) {
    return 'From $day';
  }

  @override
  String quantityLeftAt({required String quantity, required String price}) {
    return '$quantity left at $price';
  }

  @override
  String get offersEmpty => 'No offers yet. Offers you create appear here.';

  @override
  String get offersEmptySupplier =>
      'No offers yet. Open a crop in My produce to sell it before harvest.';

  @override
  String get openProduce => 'Open My produce';

  @override
  String get offerGone => 'This offer is no longer in your list.';

  @override
  String get editOffer => 'Edit offer';

  @override
  String get addToMarket => 'Add to market';

  @override
  String get addToMarketTitle => 'Add to the market?';

  @override
  String offerFact({
    required String quantity,
    required String product,
    required String price,
  }) {
    return '$quantity of $product at $price.';
  }

  @override
  String get offerAdded => 'Added to the market';

  @override
  String get reopenOffer => 'Reopen offer';

  @override
  String get reopenTitle => 'Put it back on the market?';

  @override
  String get offerReopened => 'Back on the market';

  @override
  String get closeOffer => 'Close offer';

  @override
  String get closeOfferTitle => 'Close this offer?';

  @override
  String closeOfferFact({required String product}) {
    return '$product will no longer be on the market.';
  }

  @override
  String closeOfferPending({required int count}) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count requests awaiting you are cancelled.',
      one: '1 request awaiting you is cancelled.',
    );
    return '$_temp0';
  }

  @override
  String closeOfferTaken({required String quantity}) {
    return '$quantity already sold stays as orders.';
  }

  @override
  String get offerClosedDone => 'Offer closed';

  @override
  String get offerCropOver =>
      'The crop is harvested or failed, so this can\'t go on the market again.';

  @override
  String get offerPastLastDay =>
      'Its last day has passed. Change it to put this on the market again.';

  @override
  String get offerNothingLeft =>
      'Nothing is left. Raise the quantity to put this on the market again.';

  @override
  String get priceLabel => 'Price';

  @override
  String get leftLabel => 'Left';

  @override
  String get offeredLabel => 'Offered';

  @override
  String get takenLabel => 'Taken';

  @override
  String get availableLabel => 'Available';

  @override
  String get locationLabel => 'Location';

  @override
  String get seenByLabel => 'Seen by';

  @override
  String get quantityOfferedLabel => 'Quantity to offer';

  @override
  String get enterOfferQuantity => 'Enter how much to offer.';

  @override
  String alreadyTaken({required String quantity}) {
    return '$quantity is already taken.';
  }

  @override
  String offerFromLot({required String lot}) {
    return 'Set aside from lot $lot. Its quantity changes only in My stocks.';
  }

  @override
  String get availableFromLabel => 'Available from';

  @override
  String get availableUntilLabel => 'Available until';

  @override
  String get offerSaved => 'Offer saved';

  @override
  String get sellBeforeHarvest => 'Sell before harvest';

  @override
  String get sellExplained =>
      'People you pick can request part of it now. Accepting a request becomes an order you fill from the harvest.';

  @override
  String offerSavedOffMarket({required String reason}) {
    return 'Saved, but not on the market yet. $reason';
  }

  @override
  String get navReceived => 'Requests received';

  @override
  String get receivedEmpty =>
      'No requests yet. When someone sends you one, it appears here.';

  @override
  String get backToReceived => 'Back to Requests received';

  @override
  String theyOffer({required String name, required String amount}) {
    return '$name offers $amount';
  }

  @override
  String theyWant({required String name, required String amount}) {
    return '$name wants $amount';
  }

  @override
  String deliveryOn({required String day}) {
    return 'Delivery $day';
  }

  @override
  String get acceptRequest => 'Accept request';

  @override
  String get rejectRequest => 'Reject request';

  @override
  String get acceptTitle => 'Accept this request?';

  @override
  String acceptFact({
    required String quantity,
    required String product,
    required String name,
    required String price,
    required String day,
  }) {
    return '$quantity of $product from $name at $price, on $day.';
  }

  @override
  String get acceptAddsSupply =>
      'It is added to your supplies, and they get an order to fill.';

  @override
  String get acceptAddsSupplier =>
      'They are added to your order as a supplier.';

  @override
  String get acceptMakesOrder => 'It becomes an order for you to fill.';

  @override
  String get acceptSellsStock =>
      'The quantity is theirs and comes off your offer.';

  @override
  String get acceptOverTitle => 'Accept more than you need?';

  @override
  String get acceptAnyway => 'Accept anyway';

  @override
  String get requestAcceptedDone => 'Request accepted';

  @override
  String get rejectTitle => 'Reject this request?';

  @override
  String rejectFact({
    required String name,
    required String quantity,
    required String product,
  }) {
    return '$name\'s request for $quantity of $product will be rejected.';
  }

  @override
  String get rejectReasonLabel => 'Reason, shown to them';

  @override
  String get requestRejectedDone => 'Request rejected';

  @override
  String get overDemand => 'This is more than you still need to arrange.';

  @override
  String get overOrder => 'This is more than is left to assign on your order.';

  @override
  String get overOffer =>
      'This is more than is left on your offer. Raise its quantity, or reject.';

  @override
  String get receivedLabel => 'Received';

  @override
  String get theirMessageLabel => 'Their message';

  @override
  String get youAccepted => 'You accepted this request.';

  @override
  String get youRejected => 'You rejected this request.';

  @override
  String get theyWithdrew => 'They withdrew this request.';

  @override
  String get lotAwaitingInspection => 'Awaiting inspection';

  @override
  String get lotUseSoon => 'Use soon';

  @override
  String get lotExtra => 'Extra';

  @override
  String get lotPastBestBefore => 'Past best-before';

  @override
  String get lotUsedUp => 'Used up';

  @override
  String get qualityExcellent => 'Excellent';

  @override
  String get qualityGood => 'Good';

  @override
  String get qualityFair => 'Fair';

  @override
  String get qualityPoor => 'Poor';

  @override
  String get releaseUsed => 'Used';

  @override
  String get releaseDiscarded => 'Discarded';

  @override
  String get releaseMarket => 'Put on the market';

  @override
  String releaseLine({
    required String what,
    required String quantity,
    required String when,
  }) {
    return '$what: $quantity, $when';
  }

  @override
  String get lotGone => 'This lot is no longer in your stock.';

  @override
  String get backToStocks => 'Back to My stocks';

  @override
  String get findLotHint => 'Lot code';

  @override
  String get lotCodeUnknown => 'No stock lot with that code.';

  @override
  String get findLot => 'Find lot';

  @override
  String get stocksEmpty =>
      'No stock yet. Stock you harvest or receive appears here.';

  @override
  String quantityInLot({required String quantity, required String code}) {
    return '$quantity in $code';
  }

  @override
  String bestBeforeOn({required String day}) {
    return 'Best before $day';
  }

  @override
  String stockedOn({required String day}) {
    return 'Stocked $day';
  }

  @override
  String quantityLeft({required String quantity}) {
    return '$quantity left';
  }

  @override
  String get lotInspectFirst =>
      'Record its quality and best-before to use or sell it.';

  @override
  String get lotExpiredHelp => 'It can\'t be used or sold. Discard it.';

  @override
  String get lotNothingLeft => 'Nothing is left in this lot.';

  @override
  String get inspectLot => 'Inspect';

  @override
  String get changeInspection => 'Change quality check';

  @override
  String get sellStock => 'Sell';

  @override
  String get discardStock => 'Discard';

  @override
  String get lotCodeLabel => 'Lot code';

  @override
  String get deliveredLabel => 'Delivered';

  @override
  String get stockedLabel => 'Stocked on';

  @override
  String get qualityLabelText => 'Quality';

  @override
  String get bestBeforeLabel => 'Best before';

  @override
  String get sellFromLabel => 'Extra from';

  @override
  String get storageLabel => 'Storage place';

  @override
  String get temperatureLabel => 'Temperature';

  @override
  String get moistureLabel => 'Moisture';

  @override
  String get checkedByLabel => 'Checked by';

  @override
  String get celsius => '°C';

  @override
  String get percent => '%';

  @override
  String get lotHistory => 'History';

  @override
  String get chooseQuality => 'Choose the quality.';

  @override
  String get chooseBestBefore => 'Choose the best-before day.';

  @override
  String get saveInspection => 'Save check';

  @override
  String get inspectionSaved => 'Quality check saved';

  @override
  String sellLotExplained({required String day}) {
    return 'On sale from today until $day. The quantity is set aside from this lot now.';
  }

  @override
  String get discardPart => 'Part of it';

  @override
  String get discardEverything => 'All of it';

  @override
  String get discardQuantityLabel => 'How much to discard';

  @override
  String get discardReasonLabel => 'Why';

  @override
  String get enterDiscardQuantity => 'Enter how much to discard.';

  @override
  String get enterDiscardReason => 'Say why it is discarded.';

  @override
  String get discardTitle => 'Discard this stock?';

  @override
  String discardFact({
    required String quantity,
    required String product,
    required String code,
  }) {
    return '$quantity of $product from $code will be discarded.';
  }

  @override
  String discardAllFact({required String product, required String code}) {
    return 'All the $product left in $code will be discarded.';
  }

  @override
  String discardMarketFact({required String quantity}) {
    return '$quantity still on the market comes off it and is discarded too. Requests waiting on it are cancelled.';
  }

  @override
  String get cannotBeUndone => 'This can\'t be undone.';

  @override
  String get discarded => 'Stock discarded';

  @override
  String get openStock => 'Open its stock';

  @override
  String get orderInProgress => 'In progress';

  @override
  String get orderReady => 'Ready';

  @override
  String get orderDelivered => 'Delivered';

  @override
  String get orderNotWanted => 'Buyer cancelled';

  @override
  String get orderBuyerCancelledHelp =>
      'The buyer cancelled or removed this. Contact them, then cancel the order.';

  @override
  String get orderPieceCancelledHelp =>
      'The seller cancelled this part of their order. Contact them, then cancel the order.';

  @override
  String get orderCropFailedHelp =>
      'The crop this was sold from failed. Source it elsewhere, or cancel.';

  @override
  String get orderHarvestShortHelp =>
      'The harvest came in below what was sold. Agree what will be delivered, or source the rest elsewhere.';

  @override
  String get ordersEmpty =>
      'No orders yet. Orders appear here when a buyer accepts your request.';

  @override
  String get ordersEmptyBuyer =>
      'No orders yet. Orders appear here when you sell stock on the market.';

  @override
  String get orderGone => 'This order is no longer in your list.';

  @override
  String get backToOrders => 'Back to Orders';

  @override
  String quantityFor({required String quantity, required String name}) {
    return '$quantity for $name';
  }

  @override
  String quantityFrom({required String quantity, required String name}) {
    return '$quantity from $name';
  }

  @override
  String deliverOn({required String day}) {
    return 'Deliver $day';
  }

  @override
  String deliverOnShort({required String day, required String quantity}) {
    return 'Deliver $day, $quantity to source';
  }

  @override
  String deliveredOn({required String day}) {
    return 'Delivered $day';
  }

  @override
  String get forLabel => 'For';

  @override
  String get phoneLabel => 'Phone';

  @override
  String get deliveredOnLabel => 'Delivered on';

  @override
  String get orderValueLabel => 'Order value';

  @override
  String get toSourceLabel => 'Still to source';

  @override
  String get sourceBeforeDelivering =>
      'All of it has to be sourced before it can be marked delivered.';

  @override
  String get fromSuppliers => 'From suppliers';

  @override
  String get supplierParts => 'Supplier parts';

  @override
  String get fromYourStock => 'From your stock';

  @override
  String get assignStock => 'Assign stock';

  @override
  String get markDelivered => 'Mark delivered';

  @override
  String get markReady => 'Mark ready';

  @override
  String get cancelOrder => 'Cancel order';

  @override
  String get deliverTitle => 'Mark as delivered?';

  @override
  String deliverFact({
    required String quantity,
    required String product,
    required String name,
  }) {
    return '$quantity of $product to $name.';
  }

  @override
  String get deliverMarketFact => 'It is recorded as supplied for the buyer.';

  @override
  String get deliverPieceFact =>
      'The seller confirms receiving it on their side.';

  @override
  String get cancelOrderTitle => 'Cancel this order?';

  @override
  String get cancelMarketFact =>
      'The buyer\'s demand reopens for others to supply.';

  @override
  String get cancelPieceFact => 'This part reopens on the seller\'s order.';

  @override
  String get cancelStockFact =>
      'Stock assigned to it goes back into your lots.';

  @override
  String get cancelSuppliersFact => 'Your suppliers\' parts are cancelled.';

  @override
  String get orderDeliveredDone => 'Marked as delivered';

  @override
  String get orderReadyDone => 'Marked as ready';

  @override
  String get orderCancelledDone => 'Order cancelled';

  @override
  String stillToSource({required String quantity, required String day}) {
    return '$quantity still to source, for $day';
  }

  @override
  String get assignQuantityLabel => 'How much to assign';

  @override
  String get showLots => 'Show lots';

  @override
  String get showLotsHint => 'Show lots to see which would be used.';

  @override
  String get lotsToUse => 'Lots to use';

  @override
  String stockCovers({required String covered, required String requested}) {
    return 'Your stock covers only $covered of $requested.';
  }

  @override
  String get noUsableStock =>
      'You have no stock that can be used for this order.';

  @override
  String lotsAwaitingCheck({required int count}) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count lots of this await their quality check and aren\'t used.',
      one: '1 lot of this awaits its quality check and isn\'t used.',
    );
    return '$_temp0';
  }

  @override
  String lotsTooOld({required int count}) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count lots will be past best-before by then and aren\'t used.',
      one: '1 lot will be past best-before by then and isn\'t used.',
    );
    return '$_temp0';
  }

  @override
  String get openMyStocks => 'Open My stocks';

  @override
  String assignQuantity({required String quantity}) {
    return 'Assign $quantity';
  }

  @override
  String get stockAssigned => 'Stock assigned';

  @override
  String get homeEmpty => 'Nothing needs you right now.';

  @override
  String get homeAtRisk => 'Orders at risk';

  @override
  String get homeDealsAtRisk => 'Purchases at risk';

  @override
  String get homeToAnswer => 'Requests to answer';

  @override
  String get homeOrdersDue => 'Orders to deliver';

  @override
  String get homeStock => 'Stock to look at';

  @override
  String get allMyRequests => 'All my requests';

  @override
  String get allRequestsReceived => 'All requests received';

  @override
  String get allOrders => 'All orders';

  @override
  String get allStocks => 'All stock';

  @override
  String get homeAlerts => 'Weather warnings';

  @override
  String get homeHarvests => 'Harvests coming up';

  @override
  String get homeNeeds => 'Needed on the market';

  @override
  String get allCrops => 'All crops';

  @override
  String get allNeeds => 'All needs';

  @override
  String get overdue => 'Overdue';

  @override
  String neededBy({required String day}) {
    return 'Needed by $day';
  }

  @override
  String get heavyRain => 'Heavy rain';

  @override
  String get floodExtreme => 'Extreme flood risk';

  @override
  String get floodSevere => 'Severe flood risk';

  @override
  String get floodAboveNormal => 'River above normal';

  @override
  String get weatherWarning => 'Warning';

  @override
  String get millimetres => 'mm';

  @override
  String rainExpected({required String amount, required String day}) {
    return '$amount expected, $day';
  }

  @override
  String riverFrom({required String river, required String day}) {
    return '$river, from $day';
  }

  @override
  String get askAssistant => 'Ask';

  @override
  String get assistantTitle => 'Assistant';

  @override
  String get assistantIntro =>
      'Ask about your orders, stock, crops, the market or the weather. The assistant reads your data but can\'t change anything.';

  @override
  String get askWhatFirst => 'What should I do first today?';

  @override
  String get askStockToUse => 'Which stock should I use soon?';

  @override
  String get askMarketNeeds => 'What does the market need?';

  @override
  String get askQuestionHint => 'Ask a question';

  @override
  String get sendQuestion => 'Send question';

  @override
  String get clearChat => 'Clear';

  @override
  String get assistantThinking => 'Thinking';

  @override
  String get assistantReading => 'Reading your data';

  @override
  String get assistantCanBeWrong =>
      'Answers can be wrong. Check important numbers.';

  @override
  String get briefTitle => 'Today\'s brief';

  @override
  String get briefWriting => 'Writing it now';

  @override
  String briefWrittenAt({required String time}) {
    return 'Written by AI, $time';
  }

  @override
  String get briefNone => 'There is no brief right now.';

  @override
  String get briefMarket => 'Market';

  @override
  String get briefProduce => 'Produce';

  @override
  String get briefBusiness => 'Business';

  @override
  String get briefStocks => 'Stocks';

  @override
  String get briefWeather => 'Weather';

  @override
  String get askAboutBrief => 'Ask about this';

  @override
  String get askAboutBriefQuestion =>
      'Tell me more about today\'s brief. What should I do first?';

  @override
  String get writeAgain => 'Write again';

  @override
  String get produceMarketEmpty =>
      'No produce is on sale right now. New offers appear here.';

  @override
  String produceMarketNoMatch({required String query}) {
    return 'No produce matching \"$query\" is on sale right now.';
  }

  @override
  String availableAt({required String quantity, required String price}) {
    return '$quantity available at $price';
  }

  @override
  String sellerAvailableNow({required String name}) {
    return '$name, available now';
  }

  @override
  String sellerFromDay({required String name, required String day}) {
    return '$name, from $day';
  }

  @override
  String sellerHarvestFrom({required String name, required String day}) {
    return '$name, harvest from $day';
  }

  @override
  String notHarvestedYet({required String day}) {
    return 'Not harvested yet, due from $day';
  }

  @override
  String get requestProduce => 'Request produce';

  @override
  String get requestForQuestion => 'What\'s it for?';

  @override
  String get myOwnStock => 'My own stock';

  @override
  String orderFor({required String product, required String name}) {
    return '$product for $name';
  }

  @override
  String orderStillOpen({required String quantity, required String day}) {
    return '$quantity still to arrange, deliver $day';
  }

  @override
  String sellerHas({
    required String name,
    required String quantity,
    required String price,
  }) {
    return '$name has $quantity at $price';
  }

  @override
  String get enterRequestQuantity => 'Enter how much you want.';

  @override
  String get outsideOfferDays =>
      'That\'s outside the days it\'s offered. You can still send it.';

  @override
  String sellerReviewsStock({required String name}) {
    return '$name reviews your request. If accepted, you buy it for your own stock at this price.';
  }

  @override
  String sellerReviewsOrder({required String name}) {
    return '$name reviews your request. If accepted, they join your order as a supplier at this price.';
  }

  @override
  String sourcedOf({required String sourced, required String total}) {
    return '$sourced of $total sourced';
  }

  @override
  String get getTheRest => 'Get the rest';

  @override
  String get addSupplier => 'Add supplier';

  @override
  String get askTheMarket => 'Ask the market';

  @override
  String askMarketFact({required String quantity, required String product}) {
    return 'Others can see that you need $quantity of $product, and offer to supply it.';
  }

  @override
  String onMarketFor({required String audience}) {
    return 'On the market, seen by: $audience';
  }

  @override
  String get supplierNameLabel => 'Supplier\'s name';

  @override
  String get pickupDayLabel => 'Pickup day';

  @override
  String get youPayLabel => 'You pay';

  @override
  String get enterSupplierName => 'Enter the supplier\'s name.';

  @override
  String get enterPieceQuantity => 'Enter how much they supply.';

  @override
  String get supplierAdded => 'Supplier added';

  @override
  String youPayPrice({required String price}) {
    return 'You pay $price';
  }

  @override
  String get stocksInStockTab => 'In stock';

  @override
  String get stocksIncomingTab => 'Incoming';

  @override
  String get incomingEmpty =>
      'Nothing on its way. What you buy for stock and what suppliers owe your orders shows here.';

  @override
  String dueForOrder({required String day, required String name}) {
    return '$day, order for $name';
  }

  @override
  String dueForStock({required String day}) {
    return '$day, for your stock';
  }

  @override
  String dueOwnCrop({required String day}) {
    return '$day, your own crop';
  }

  @override
  String cropExpected({required String quantity}) {
    return '$quantity expected';
  }

  @override
  String get receiveSupply => 'Receive';

  @override
  String get receiveIntoStock => 'Into my stock';

  @override
  String get receiveDirect => 'Straight to the buyer';

  @override
  String get receiveStockFact => 'It gets a lot code. Check its quality next.';

  @override
  String get receiveOrderStockFact =>
      'It gets a lot code, and what the order needs is set aside from it. Check its quality next.';

  @override
  String receiveDirectFact({required String name}) {
    return 'It goes to $name with the order and doesn\'t enter your stock.';
  }

  @override
  String get arrivedLabel => 'How much arrived';

  @override
  String get enterArrived => 'Enter how much arrived.';

  @override
  String get pricePaidLabel => 'Price you pay';

  @override
  String get enterPricePaid => 'Enter the price you pay.';

  @override
  String receivedAsLot({required String code}) {
    return 'Received as $code.';
  }

  @override
  String receivedForOrder({
    required String code,
    required String quantity,
    required String name,
  }) {
    return 'Received as $code. $quantity set aside for $name.';
  }

  @override
  String get receivedDirectDone => 'Received. Deliver it with the order.';

  @override
  String receiveFrom({required String name}) {
    return 'Receive from $name';
  }

  @override
  String get incomingGone => 'This delivery isn\'t waiting to be received.';

  @override
  String get newDemand => 'New demand';

  @override
  String get demandsEmpty =>
      'No demands yet. Add what you need, and let others offer to supply it.';

  @override
  String demandNeed({required String quantity, required String when}) {
    return '$quantity, $when';
  }

  @override
  String get demandNotSupplied => 'Not supplied';

  @override
  String get demandPartly => 'Partly supplied';

  @override
  String get demandFulfilled => 'Fulfilled';

  @override
  String get demandOver => 'Over-supplied';

  @override
  String get supplyPending => 'Pending';

  @override
  String get supplyAgreed => 'Agreed';

  @override
  String get supplySupplied => 'Supplied';

  @override
  String get suppliedSoFarLabel => 'Delivered so far';

  @override
  String get whoIsSupplying => 'Who is supplying';

  @override
  String get suppliesFailed => 'Couldn\'t load who is supplying.';

  @override
  String get marketTitle => 'Market';

  @override
  String get demandNotOnMarket =>
      'Only you can see this. Add it to the market so others can offer to supply it.';

  @override
  String get demandClosedOnMarket =>
      'No longer on the market: all of it is arranged.';

  @override
  String demandMarketFact({required String product}) {
    return 'Others will see that you need $product, and how much is still to arrange.';
  }

  @override
  String get addedToMarket => 'Added to the market';

  @override
  String get periodQuestion => 'When do you need it?';

  @override
  String get periodDay => 'On one day';

  @override
  String get periodWeek => 'Over a week';

  @override
  String get periodMonth => 'Over a month';

  @override
  String get dayNeededLabel => 'Day';

  @override
  String get weekStartLabel => 'First day of the week';

  @override
  String get monthLabel => 'Any day in the month';

  @override
  String get quantityNeededLabel => 'How much you need';

  @override
  String get chooseProductHint => 'Choose a product';

  @override
  String get chooseProduct => 'Choose a product.';

  @override
  String get enterNeeded => 'Enter how much you need.';

  @override
  String get noProducts =>
      'You have no products yet. Add them on the web portal, then come back.';

  @override
  String get saveDemand => 'Add demand';

  @override
  String get demandAdded => 'Demand added';

  @override
  String get demandGone => 'This demand isn\'t there any more.';

  @override
  String get backToDemands => 'Back to Demands';

  @override
  String get whichDemandQuestion => 'Which demand is it for?';

  @override
  String demandStillNeeds({required String quantity, required String when}) {
    return '$quantity still needed, $when';
  }

  @override
  String get chooseDemand => 'Choose which demand this is for.';

  @override
  String noDemandForOffer({required String unit}) {
    return 'You have no demand in $unit that still needs supply.';
  }

  @override
  String sellerReviewsDemand({required String name}) {
    return '$name reviews your request. If accepted, it is added to your demand\'s supplies at this price.';
  }

  @override
  String get deliveriesEmpty =>
      'Nothing on its way. Supplies for your demands show here.';

  @override
  String expectedOn({required String day}) {
    return 'Expected $day';
  }

  @override
  String get arrivedOnLabel => 'Day it arrived';

  @override
  String get buyerReceiveFact =>
      'It goes into your stock, ready for its quality check. If a different amount arrived, change it on the web portal first.';

  @override
  String get receivedCheckStocks => 'Received. Check it in My stocks.';

  @override
  String get moreRequests => 'Requests';

  @override
  String get moreSelling => 'Selling and stock';

  @override
  String get moreSettings => 'Settings';

  @override
  String get profileAccountSection => 'Account';

  @override
  String get profileSecuritySection => 'Security';

  @override
  String get editProfile => 'Edit profile';

  @override
  String get notificationsTitle => 'Notifications';

  @override
  String notificationsUnread({required int count}) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Notifications, $count unread',
      one: 'Notifications, 1 unread',
    );
    return '$_temp0';
  }

  @override
  String get notificationsManyUnread => '99+';

  @override
  String get notificationsEmpty =>
      'No notifications. Requests, answers, deliveries and reminders show here.';

  @override
  String get notificationNew => 'New';

  @override
  String get notificationsReadAll => 'Mark all as read';

  @override
  String get notificationsOlder => 'Show older';

  @override
  String get notificationSettingsTitle => 'Notification settings';

  @override
  String get notificationSettingsEmpty =>
      'There is nothing to switch on or off.';

  @override
  String get notificationCategoryNewRequest => 'New requests';

  @override
  String get notificationCategoryNewRequestDetail =>
      'Someone asks to supply you or to buy from you';

  @override
  String get notificationCategoryAnswer => 'Answers to my requests';

  @override
  String get notificationCategoryAnswerDetail =>
      'Your requests are accepted, rejected or closed';

  @override
  String get notificationCategoryOrderChange => 'Order changes';

  @override
  String get notificationCategoryOrderChangeDetail =>
      'The other side cancels something';

  @override
  String get notificationCategoryCropProblem => 'Crop problems';

  @override
  String get notificationCategoryCropProblemDetail =>
      'A crop you asked for fails or comes in short';

  @override
  String get notificationCategoryDelivery => 'Deliveries';

  @override
  String get notificationCategoryDeliveryDetail =>
      'Something is marked delivered or received';

  @override
  String get notificationCategoryReminder => 'Reminders';

  @override
  String get notificationCategoryReminderDetail =>
      'Orders and deliveries due, harvests, stock near best-before';

  @override
  String get notificationSupplyRequestReceived => 'Offer to supply';

  @override
  String notificationSupplyRequestReceivedBody({
    required String name,
    required String quantity,
    required String product,
  }) {
    return '$name offers $quantity of $product';
  }

  @override
  String get notificationOfferRequestReceived => 'Request for your produce';

  @override
  String notificationOfferRequestReceivedBody({
    required String name,
    required String quantity,
    required String product,
  }) {
    return '$name wants $quantity of $product';
  }

  @override
  String get notificationRequestAccepted => 'Request accepted';

  @override
  String notificationRequestAcceptedBody({
    required String name,
    required String quantity,
    required String product,
  }) {
    return '$name accepted $quantity of $product';
  }

  @override
  String get notificationRequestRejected => 'Request rejected';

  @override
  String notificationRequestRejectedBody({
    required String name,
    required String quantity,
    required String product,
  }) {
    return '$name rejected $quantity of $product';
  }

  @override
  String get notificationRequestClosed => 'Request closed';

  @override
  String notificationRequestClosedBody({
    required String name,
    required String quantity,
    required String product,
  }) {
    return '$name is no longer taking your request for $quantity of $product';
  }

  @override
  String get notificationOrderCancelled => 'Order cancelled';

  @override
  String notificationOrderCancelledBody({
    required String name,
    required String quantity,
    required String product,
  }) {
    return '$name won\'t supply $quantity of $product';
  }

  @override
  String get notificationSupplyCancelled => 'Supply cancelled';

  @override
  String notificationSupplyCancelledBody({
    required String name,
    required String quantity,
    required String product,
  }) {
    return '$name no longer wants $quantity of $product';
  }

  @override
  String get notificationPartCancelled => 'Part of an order cancelled';

  @override
  String notificationPartCancelledBody({
    required String name,
    required String quantity,
    required String product,
  }) {
    return '$name cancelled $quantity of $product';
  }

  @override
  String get notificationCropFailed => 'Crop failed';

  @override
  String notificationCropFailedBody({
    required String name,
    required String quantity,
    required String product,
  }) {
    return '$name\'s $product crop failed. You asked for $quantity';
  }

  @override
  String get notificationCropShort => 'Harvest came in short';

  @override
  String notificationCropShortBody({
    required String name,
    required String quantity,
    required String product,
  }) {
    return '$name harvested less $product than was sold. You asked for $quantity';
  }

  @override
  String get notificationDelivered => 'Marked delivered';

  @override
  String notificationDeliveredBody({
    required String name,
    required String quantity,
    required String product,
  }) {
    return '$name delivered $quantity of $product';
  }

  @override
  String get notificationReceived => 'Marked received';

  @override
  String notificationReceivedBody({
    required String name,
    required String quantity,
    required String product,
  }) {
    return '$name received $quantity of $product';
  }

  @override
  String get notificationOrderDue => 'Order due';

  @override
  String notificationOrderDueBody({
    required String quantity,
    required String product,
    required String day,
  }) {
    return '$quantity of $product, due $day';
  }

  @override
  String get notificationDeliveryDue => 'Delivery due';

  @override
  String notificationDeliveryDueBody({
    required String name,
    required String quantity,
    required String product,
    required String day,
  }) {
    return '$quantity of $product from $name, due $day';
  }

  @override
  String get notificationHarvestDue => 'Harvest coming up';

  @override
  String notificationHarvestDueBody({
    required String product,
    required String day,
  }) {
    return '$product, from $day';
  }

  @override
  String get notificationStockExpiring => 'Stock near best-before';

  @override
  String notificationStockExpiringBody({
    required String quantity,
    required String product,
    required String day,
  }) {
    return '$quantity of $product, best before $day';
  }

  @override
  String get notificationOther => 'Update';

  @override
  String notificationWithReason({
    required String what,
    required String reason,
  }) {
    return '$what. Reason: $reason';
  }

  @override
  String get detailNeed => 'Need';

  @override
  String get detailMarketOffer => 'Produce for sale';

  @override
  String get detailOffer => 'Offer';

  @override
  String get detailDemand => 'Demand';

  @override
  String get detailCrop => 'Crop';

  @override
  String get detailRequest => 'Request';

  @override
  String get detailLot => 'Stock lot';

  @override
  String get detailOrder => 'Order';

  @override
  String get today => 'Today';

  @override
  String get yesterday => 'Yesterday';

  @override
  String get marketProductsTab => 'Products';

  @override
  String get marketDemandsTab => 'Demands & orders';

  @override
  String get marketStocksTab => 'Stocks';

  @override
  String get marketProducedTab => 'Produced';

  @override
  String get productsEmpty => 'Nothing is on the market yet.';

  @override
  String productsNoMatch({required String query}) {
    return 'No product matching \"$query\" is on the market.';
  }

  @override
  String get stockMarketEmpty =>
      'No stock is on sale right now. New offers appear here.';

  @override
  String stockMarketNoMatch({required String query}) {
    return 'No stock matching \"$query\" is on sale right now.';
  }

  @override
  String get balanceShort => 'Short';

  @override
  String get balanceCoveredLater => 'Covered later';

  @override
  String get balanceCovered => 'Covered';

  @override
  String get balanceSupplyOnly => 'Supply only';

  @override
  String verdictShort({required String quantity}) {
    return 'Short by $quantity';
  }

  @override
  String verdictCoveredLaterFrom({required String day}) {
    return 'Covered once supply arrives, from $day';
  }

  @override
  String get verdictCoveredLater => 'Covered once supply arrives';

  @override
  String verdictCovered({required String quantity}) {
    return 'Covered, $quantity spare for sale';
  }

  @override
  String get verdictNoDemand => 'Nobody asking yet';

  @override
  String productAmounts({
    required String needed,
    required String forSale,
    required String coming,
  }) {
    return 'Wanted $needed · For sale $forSale · Coming $coming';
  }

  @override
  String get ordersToFillTab => 'To fill';

  @override
  String get ordersPlacedTab => 'Placed by me';

  @override
  String get placedEmpty =>
      'Nothing yet. Requests you send on other sellers\' stock or suppliers\' produce appear here once accepted.';

  @override
  String get placedForStock => 'Bought for stock';

  @override
  String get placedListed => 'Listed in My stocks';

  @override
  String get placedRemoved => 'Removed from the order';

  @override
  String get stocksAllocateTab => 'Allocate';

  @override
  String get stocksReleasedTab => 'Released';

  @override
  String get stocksExtraTab => 'Extra';

  @override
  String get stocksWasteTab => 'Waste';

  @override
  String get stocksOutgoingTab => 'Outgoing';

  @override
  String get stocksOnMarketTab => 'On market';

  @override
  String get allocateInPortal =>
      'Allocating stock to your needs isn\'t in the app yet. Use the web portal for now.';

  @override
  String get releasedEmpty =>
      'Nothing released yet. Stock you allocate on the web portal appears here.';

  @override
  String releasedFact({required String quantity}) {
    return '$quantity released';
  }

  @override
  String releaseNeededOn({required String code, required String day}) {
    return '$code · for $day';
  }

  @override
  String get extraEmpty => 'No extra stock, and nothing past its best-before.';

  @override
  String get wasteEmpty => 'Nothing wasted.';

  @override
  String wastedOn({required String day}) {
    return 'Wasted on $day';
  }

  @override
  String get outgoingEmpty => 'No orders waiting to go out.';

  @override
  String get deliveredEmpty => 'No orders delivered yet.';

  @override
  String get chartNumbers => 'Numbers';

  @override
  String chartWeekOf({required String day}) {
    return 'Week of $day';
  }

  @override
  String productInUnit({required String product, required String unit}) {
    return '$product ($unit)';
  }

  @override
  String get chartsMarket => 'Market';

  @override
  String get chartsProduce => 'Produce';

  @override
  String get chartsBusiness => 'Business';

  @override
  String get chartsStocks => 'Stocks';

  @override
  String get chartsMarketEmpty =>
      'Nothing on the market yet. Demand posts and offers show up here as people post them.';

  @override
  String get chartsProduceEmpty =>
      'No produce planned yet. Crops you plan under My produce show up here.';

  @override
  String get chartsBusinessEmpty =>
      'No stock yet. Once you buy stock or receive supplies, what it costs, earns and wastes shows up here.';

  @override
  String get chartsBusinessEmptyBuyer =>
      'No stock yet. Once supplies are accepted, what they cost, earn and waste shows up here.';

  @override
  String get chartsStocksEmpty =>
      'No stock recorded yet. Stock you receive into My stocks shows up here.';

  @override
  String get chartsProductsInDemand => 'Products in demand';

  @override
  String get chartsShortOfSupply => 'Short of supply';

  @override
  String get chartsOffersForSale => 'Offers for sale now';

  @override
  String get chartsOffersComing => 'Offers coming to market';

  @override
  String get chartsCropsGrowing => 'Crops growing';

  @override
  String get chartsCropsAtRisk => 'Crops at risk';

  @override
  String get chartsNextHarvest => 'Next harvest';

  @override
  String chartsNextHarvestValue({
    required String product,
    required String day,
  }) {
    return '$product, $day';
  }

  @override
  String get chartsNone => 'None';

  @override
  String get chartsPaid => 'Paid for stock';

  @override
  String get chartsEarned => 'Earned on the market';

  @override
  String get chartsProfit => 'Market profit';

  @override
  String get chartsLostToWaste => 'Lost to waste';

  @override
  String get chartsToPay => 'To pay for incoming';

  @override
  String get chartDemandVsSupply => 'Demand vs supply';

  @override
  String get chartDemandVsSupplyHelp =>
      'The most wanted products: what\'s needed, for sale now and coming. Each is in its product\'s unit.';

  @override
  String get chartDemandVsSupplyEmpty =>
      'Nobody is asking for anything right now.';

  @override
  String get chartMarketBalance => 'Market balance';

  @override
  String get chartMarketBalanceHelp =>
      'How many products are short, covered later, covered, or for sale with nobody asking.';

  @override
  String get chartWeekly => 'Coming vs needed, week by week';

  @override
  String chartWeeklyHelp({required String unit}) {
    return 'In $unit, the unit most of the market trades in. Needs already due count in this week.';
  }

  @override
  String get chartWeeklyEmpty => 'Nothing coming or needed yet.';

  @override
  String get chartNeeded => 'Needed';

  @override
  String get chartForSaleNow => 'For sale now';

  @override
  String get chartComing => 'Coming';

  @override
  String get chartPipeline => 'Harvest pipeline by product';

  @override
  String get chartPipelineHelp =>
      'How much of each crop still to harvest is sold ahead, and what\'s harvested so far. Each bar is in its product\'s unit.';

  @override
  String get chartPipelineEmpty => 'No crops to show yet.';

  @override
  String get chartSoldAhead => 'Sold ahead';

  @override
  String get chartNotSoldYet => 'Not sold yet';

  @override
  String get chartHarvested => 'Harvested';

  @override
  String get chartOutlook => '8-week harvest outlook';

  @override
  String get chartOutlookHelp =>
      'What you expect to harvest each week. Each product is in its own unit.';

  @override
  String get chartOutlookEmpty => 'No harvests in the next 8 weeks.';

  @override
  String get chartMoney => 'Where the money went';

  @override
  String get chartMoneyHelp =>
      'What you paid for stock: still in stock, used, on the market, sold or wasted.';

  @override
  String get chartMoneyEmpty => 'Nothing paid for yet.';

  @override
  String get chartSpend => 'Top products by spend';

  @override
  String get chartSpendHelp =>
      'What you paid for each product, and where it went.';

  @override
  String get chartSpendEmpty => 'No products yet.';

  @override
  String get chartPaid => 'Paid';

  @override
  String get chartInStock => 'In stock';

  @override
  String get chartUsed => 'Used';

  @override
  String get chartOnMarket => 'On market';

  @override
  String get chartSold => 'Sold';

  @override
  String get chartWasted => 'Wasted';

  @override
  String get chartIncoming => 'Incoming';

  @override
  String get chartStockByProduct => 'Stock by product';

  @override
  String get chartStockByProductHelp =>
      'What happened to what you received, and what\'s still coming. Each bar is in its product\'s unit.';

  @override
  String get chartWaste => 'Waste by product';

  @override
  String get chartWasteHelp =>
      'The share of what you received that was discarded or expired.';

  @override
  String get chartWasteEmpty => 'No waste recorded.';

  @override
  String get weatherTitle => 'Weather';

  @override
  String weatherAt({required String place, required String degrees}) {
    return 'Weather at $place: $degrees. Show every place.';
  }

  @override
  String weatherDegrees({required int degrees}) {
    return '$degrees°';
  }

  @override
  String get weatherNoTemperature => '–°';

  @override
  String weatherNow({required String degrees, required String description}) {
    return '$degrees, $description';
  }

  @override
  String weatherRainChance({required int percent}) {
    return '$percent% chance of rain';
  }

  @override
  String get weatherUnavailable => 'Weather unavailable';

  @override
  String get weatherHere => 'Where you are';

  @override
  String get weatherDefault => 'Default';

  @override
  String get weatherUseHere => 'Show the weather where you are';

  @override
  String get weatherDenied =>
      'Without your location, the weather shows only for your saved places.';

  @override
  String get weatherBlocked =>
      'Location is not allowed for AgriSync. Allow it in the phone\'s settings to see the weather where you are.';

  @override
  String get weatherLocationOff =>
      'Location is turned off on this phone. Turn it on to see the weather where you are.';

  @override
  String get openPhoneSettings => 'Open settings';

  @override
  String get weatherNoPlaces =>
      'You have no saved places yet. Add your farm, shop or store to see their weather here.';

  @override
  String weatherUpdated({required String time}) {
    return 'Updated $time';
  }

  @override
  String get weatherAddPlaces => 'Add locations';

  @override
  String get weatherManagePlaces => 'Manage locations';

  @override
  String get chartProductCount => 'Products';

  @override
  String get chartAmount => 'Amount';

  @override
  String chartPercent({required num percent}) {
    return '$percent%';
  }

  @override
  String get locationsEmpty =>
      'No saved places yet. Add your farm, shop or store to see the weather there.';

  @override
  String get addLocation => 'Add location';

  @override
  String get editLocation => 'Edit location';

  @override
  String get locationDefault => 'Default';

  @override
  String get locationNameLabel => 'Name';

  @override
  String get locationNameHint => 'Such as Home farm';

  @override
  String get addressLine1Label => 'Address';

  @override
  String get addressLine2Label => 'Address line 2';

  @override
  String get provinceLabel => 'Province';

  @override
  String get districtLabel => 'District';

  @override
  String get cityLabel => 'City';

  @override
  String get locationMapLabel => 'Place on the map';

  @override
  String get locationMapHelp =>
      'Tap the map or drag the pin to where the place is. The city, district and province are filled from the pin.';

  @override
  String get locationNoMap =>
      'The map isn\'t set up in this version. Use where you are now, or choose the city: the place is then its centre.';

  @override
  String get locationUseHere => 'Use where I am now';

  @override
  String get locationNotFound =>
      'Your position couldn\'t be found. Try again, or mark the place yourself.';

  @override
  String get locationDenied =>
      'Without your location, mark the place on the map or choose the city.';

  @override
  String get locationBlocked =>
      'Location is not allowed for AgriSync. Allow it in the phone\'s settings, or mark the place yourself.';

  @override
  String get locationOff =>
      'Location is turned off on this phone. Turn it on, or mark the place yourself.';

  @override
  String get enterLocationName => 'Enter a name for the place.';

  @override
  String get enterAddress => 'Enter the address.';

  @override
  String get chooseCity => 'Choose the province, district and city.';

  @override
  String get locationAdded => 'Location added';

  @override
  String get locationSaved => 'Changes saved';

  @override
  String get makeDefaultLocation => 'Make default';

  @override
  String defaultLocationChanged({required String name}) {
    return '$name is your default location now.';
  }

  @override
  String get deleteLocation => 'Delete location';

  @override
  String deleteLocationTitle({required String name}) {
    return 'Delete $name?';
  }

  @override
  String get deleteLocationFact => 'It won\'t show in the weather any more.';

  @override
  String get deleteDefaultFact =>
      'Your oldest other location becomes the default.';

  @override
  String get locationDeleted => 'Location deleted';

  @override
  String get regionsFailed => 'The list of cities couldn\'t be loaded.';

  @override
  String get choosePlace =>
      'Mark the place on the map, or use where you are now.';

  @override
  String get locationGone => 'This location was deleted.';

  @override
  String get backToLocations => 'Back to locations';
}
