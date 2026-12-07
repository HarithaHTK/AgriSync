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
}
