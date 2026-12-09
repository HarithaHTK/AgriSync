import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_en.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'generated/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[Locale('en')];

  /// Product name. Don't translate.
  ///
  /// In en, this message translates to:
  /// **'AgriSync'**
  String get appName;

  /// Button that repeats a failed load.
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get tryAgain;

  /// Button that closes a confirmation without doing anything.
  ///
  /// In en, this message translates to:
  /// **'Not now'**
  String get notNow;

  /// Read by screen readers while a list loads.
  ///
  /// In en, this message translates to:
  /// **'Loading'**
  String get loading;

  /// Shown in an empty date field.
  ///
  /// In en, this message translates to:
  /// **'Choose a date'**
  String get chooseDate;

  /// Label of a field that can be left empty.
  ///
  /// In en, this message translates to:
  /// **'{label} (optional)'**
  String optionalField({required String label});

  /// An amount in Sri Lankan rupees, already formatted.
  ///
  /// In en, this message translates to:
  /// **'Rs. {amount}'**
  String money({required String amount});

  /// Such as 120 kg.
  ///
  /// In en, this message translates to:
  /// **'{quantity} {unit}'**
  String quantityWithUnit({required String quantity, required String unit});

  /// Such as Rs. 90.00 per kg.
  ///
  /// In en, this message translates to:
  /// **'{price} per {unit}'**
  String pricePerUnit({required String price, required String unit});

  /// No connection, or the server took too long.
  ///
  /// In en, this message translates to:
  /// **'Can\'t reach the server. Check your connection and try again.'**
  String get failureConnection;

  /// The server refused a form without saying why.
  ///
  /// In en, this message translates to:
  /// **'Check what you entered and try again.'**
  String get failureInvalid;

  /// The session ended.
  ///
  /// In en, this message translates to:
  /// **'Sign in to continue.'**
  String get failureSignedOut;

  /// The user's role or account may not see or do this.
  ///
  /// In en, this message translates to:
  /// **'You don\'t have access to this.'**
  String get failureNotAllowed;

  /// The item was deleted or never existed.
  ///
  /// In en, this message translates to:
  /// **'This is no longer available.'**
  String get failureNotFound;

  /// Someone else acted first, and the server didn't explain.
  ///
  /// In en, this message translates to:
  /// **'This has changed. Check it and try again.'**
  String get failureConflict;

  /// A fault on the server or in the app.
  ///
  /// In en, this message translates to:
  /// **'Something went wrong. Try again.'**
  String get failureServer;

  /// Button that closes a message.
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get close;

  /// Title of the sign-in card. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Sign in to AgriSync'**
  String get signInTitle;

  /// Label of the email field.
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get emailLabel;

  /// Label of the password field.
  ///
  /// In en, this message translates to:
  /// **'Password'**
  String get passwordLabel;

  /// Button that sends the sign-in or register form.
  ///
  /// In en, this message translates to:
  /// **'Continue'**
  String get continueAction;

  /// Tooltip of the button that shows the typed password.
  ///
  /// In en, this message translates to:
  /// **'Show password'**
  String get showPassword;

  /// Tooltip of the button that hides the typed password.
  ///
  /// In en, this message translates to:
  /// **'Hide password'**
  String get hidePassword;

  /// Link under the password field.
  ///
  /// In en, this message translates to:
  /// **'Forgot password?'**
  String get forgotPassword;

  /// Title of the message shown by the link.
  ///
  /// In en, this message translates to:
  /// **'Forgot your password?'**
  String get forgotPasswordTitle;

  /// Tells people how to get a new password. It must not name an email address or phone number.
  ///
  /// In en, this message translates to:
  /// **'An AgriSync admin can reset it for you. Ask them, then sign in with the new password.'**
  String get forgotPasswordBody;

  /// Button that ends the session.
  ///
  /// In en, this message translates to:
  /// **'Sign out'**
  String get signOut;

  /// Tagline under the logo. The same line as on the web portal's sign-in page.
  ///
  /// In en, this message translates to:
  /// **'From farm to buyer, in sync'**
  String get brandTagline;

  /// One-line description under the tagline. {audience} is shown in bold.
  ///
  /// In en, this message translates to:
  /// **'A demand-driven agricultural supply chain platform connecting {audience} in one place.'**
  String brandDescription({required String audience});

  /// Who the platform connects. Shown in bold inside the description.
  ///
  /// In en, this message translates to:
  /// **'growers and buyers'**
  String get brandAudience;

  /// Shown in the empty email field.
  ///
  /// In en, this message translates to:
  /// **'Your email'**
  String get emailHint;

  /// Shown in the empty password field.
  ///
  /// In en, this message translates to:
  /// **'Your password'**
  String get passwordHint;

  /// Title of the register card. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Sign up to AgriSync'**
  String get signUpTitle;

  /// Before the link to the register screen.
  ///
  /// In en, this message translates to:
  /// **'Don\'t have an account?'**
  String get noAccount;

  /// Link that opens the register screen.
  ///
  /// In en, this message translates to:
  /// **'Sign up'**
  String get signUpLink;

  /// Before the link back to sign-in.
  ///
  /// In en, this message translates to:
  /// **'Already have an account?'**
  String get haveAccount;

  /// Link that goes back to sign-in.
  ///
  /// In en, this message translates to:
  /// **'Sign in'**
  String get signInLink;

  /// Above the buyer, seller and supplier choices.
  ///
  /// In en, this message translates to:
  /// **'What best describes you?'**
  String get accountTypeQuestion;

  /// Account type.
  ///
  /// In en, this message translates to:
  /// **'Buyer'**
  String get accountBuyer;

  /// One line explaining the buyer account.
  ///
  /// In en, this message translates to:
  /// **'I want to buy produce'**
  String get accountBuyerHint;

  /// Account type.
  ///
  /// In en, this message translates to:
  /// **'Seller'**
  String get accountSeller;

  /// One line explaining the seller account.
  ///
  /// In en, this message translates to:
  /// **'I want to sell produce'**
  String get accountSellerHint;

  /// Account type.
  ///
  /// In en, this message translates to:
  /// **'Supplier'**
  String get accountSupplier;

  /// One line explaining the supplier account.
  ///
  /// In en, this message translates to:
  /// **'I grow or produce goods'**
  String get accountSupplierHint;

  /// Label of the first name field.
  ///
  /// In en, this message translates to:
  /// **'First name'**
  String get firstNameLabel;

  /// Label of the last name field.
  ///
  /// In en, this message translates to:
  /// **'Last name'**
  String get lastNameLabel;

  /// Label of the second password field.
  ///
  /// In en, this message translates to:
  /// **'Confirm password'**
  String get confirmPasswordLabel;

  /// Shown in the empty second password field.
  ///
  /// In en, this message translates to:
  /// **'Confirm your password'**
  String get confirmPasswordHint;

  /// Followed by the Privacy Policy link, next to a checkbox.
  ///
  /// In en, this message translates to:
  /// **'I agree to the'**
  String get agreeTo;

  /// Name of the policy, used as a link.
  ///
  /// In en, this message translates to:
  /// **'Privacy Policy'**
  String get privacyPolicy;

  /// Shown when the link is tapped, until the policy is written.
  ///
  /// In en, this message translates to:
  /// **'The Privacy Policy page isn\'t available yet.'**
  String get privacyUnavailable;

  /// No account type was chosen.
  ///
  /// In en, this message translates to:
  /// **'Choose whether you are a buyer, seller or supplier.'**
  String get chooseAccountType;

  /// The checkbox wasn't ticked.
  ///
  /// In en, this message translates to:
  /// **'Please agree to the Privacy Policy.'**
  String get agreeRequired;

  /// Tab and screen title.
  ///
  /// In en, this message translates to:
  /// **'Home'**
  String get navHome;

  /// Tab and screen title.
  ///
  /// In en, this message translates to:
  /// **'Market'**
  String get navMarket;

  /// Tab and screen title.
  ///
  /// In en, this message translates to:
  /// **'My produce'**
  String get navProduce;

  /// Tab and screen title.
  ///
  /// In en, this message translates to:
  /// **'Demands'**
  String get navDemands;

  /// Tab, More row and screen title.
  ///
  /// In en, this message translates to:
  /// **'Orders'**
  String get navOrders;

  /// Tab, More row and screen title.
  ///
  /// In en, this message translates to:
  /// **'My stocks'**
  String get navStocks;

  /// Tab and screen title.
  ///
  /// In en, this message translates to:
  /// **'More'**
  String get navMore;

  /// More row and screen title.
  ///
  /// In en, this message translates to:
  /// **'My requests'**
  String get navRequests;

  /// More row and screen title.
  ///
  /// In en, this message translates to:
  /// **'My offers'**
  String get navOffers;

  /// More row and screen title.
  ///
  /// In en, this message translates to:
  /// **'Locations'**
  String get navLocations;

  /// More row and screen title.
  ///
  /// In en, this message translates to:
  /// **'Profile'**
  String get navProfile;

  /// Title of the sign-out confirmation.
  ///
  /// In en, this message translates to:
  /// **'Sign out?'**
  String get signOutTitle;

  /// What signing out means.
  ///
  /// In en, this message translates to:
  /// **'You\'ll need your email and password to sign in again.'**
  String get signOutFact;

  /// Shown to administrators instead of the app.
  ///
  /// In en, this message translates to:
  /// **'Admin work is done on the web portal.'**
  String get adminUsePortal;

  /// Label on the profile screen.
  ///
  /// In en, this message translates to:
  /// **'Account type'**
  String get accountType;

  /// Account type.
  ///
  /// In en, this message translates to:
  /// **'Admin'**
  String get accountAdmin;

  /// Button that saves the profile.
  ///
  /// In en, this message translates to:
  /// **'Save changes'**
  String get saveChanges;

  /// Message after saving.
  ///
  /// In en, this message translates to:
  /// **'Profile saved'**
  String get profileSaved;

  /// Under the label of the current password field on the profile.
  ///
  /// In en, this message translates to:
  /// **'Needed to change your email.'**
  String get emailChangeNeedsPassword;

  /// Button and screen title.
  ///
  /// In en, this message translates to:
  /// **'Change password'**
  String get changePassword;

  /// Label.
  ///
  /// In en, this message translates to:
  /// **'Current password'**
  String get currentPasswordLabel;

  /// Label.
  ///
  /// In en, this message translates to:
  /// **'New password'**
  String get newPasswordLabel;

  /// Label.
  ///
  /// In en, this message translates to:
  /// **'Confirm new password'**
  String get confirmNewPasswordLabel;

  /// Shown in the empty new password field.
  ///
  /// In en, this message translates to:
  /// **'At least 8 characters'**
  String get newPasswordHint;

  /// Message after changing the password.
  ///
  /// In en, this message translates to:
  /// **'Password changed. Your other devices are signed out.'**
  String get passwordChanged;

  /// A screen that is still to be built. {name} is its title.
  ///
  /// In en, this message translates to:
  /// **'{name} isn\'t in the app yet. Use the web portal for now.'**
  String notInAppYet({required String name});

  /// A period of days.
  ///
  /// In en, this message translates to:
  /// **'{start} to {end}'**
  String dateRange({required String start, required String end});

  /// Hint in the market's search field.
  ///
  /// In en, this message translates to:
  /// **'Search by product'**
  String get searchByProduct;

  /// Tooltip of the button that empties the search field.
  ///
  /// In en, this message translates to:
  /// **'Clear search'**
  String get clearSearch;

  /// The market has no open needs.
  ///
  /// In en, this message translates to:
  /// **'Nothing needs supply right now. New needs appear here.'**
  String get marketEmpty;

  /// The search found nothing.
  ///
  /// In en, this message translates to:
  /// **'Nothing matching \"{query}\" needs supply right now.'**
  String marketNoMatch({required String query});

  /// How much nobody has agreed to supply yet.
  ///
  /// In en, this message translates to:
  /// **'{quantity} still needed'**
  String stillNeeded({required String quantity});

  /// Second line of a market row: who needs it and when.
  ///
  /// In en, this message translates to:
  /// **'{name}, needed {when}'**
  String posterNeedsBy({required String name, required String when});

  /// Status of a request that hasn't been answered.
  ///
  /// In en, this message translates to:
  /// **'Awaiting review'**
  String get requestAwaitingReview;

  /// A need that closed or was removed.
  ///
  /// In en, this message translates to:
  /// **'This is no longer on the market.'**
  String get needGone;

  /// Button that returns to the list.
  ///
  /// In en, this message translates to:
  /// **'Back to Market'**
  String get backToMarket;

  /// Button and screen title.
  ///
  /// In en, this message translates to:
  /// **'Request to supply'**
  String get requestToSupply;

  /// Progress of a need.
  ///
  /// In en, this message translates to:
  /// **'{arranged} of {total} arranged'**
  String arrangedOf({required String arranged, required String total});

  /// Label before the day or period something is needed.
  ///
  /// In en, this message translates to:
  /// **'Needed'**
  String get neededLabel;

  /// Label before the poster's name when their role isn't known.
  ///
  /// In en, this message translates to:
  /// **'Posted by'**
  String get postedByLabel;

  /// Label of the product's category.
  ///
  /// In en, this message translates to:
  /// **'Category'**
  String get categoryLabel;

  /// Heading over the poster's notes.
  ///
  /// In en, this message translates to:
  /// **'Notes'**
  String get notesLabel;

  /// Heading over the parts a demand is delivered in.
  ///
  /// In en, this message translates to:
  /// **'Portions'**
  String get portionsTitle;

  /// Heading over your own requests for a need.
  ///
  /// In en, this message translates to:
  /// **'Your requests'**
  String get yourRequests;

  /// One of your requests.
  ///
  /// In en, this message translates to:
  /// **'{quantity} at {price}, on {day}'**
  String requestSummary({
    required String quantity,
    required String price,
    required String day,
  });

  /// Why a buyer has no button.
  ///
  /// In en, this message translates to:
  /// **'Buyer accounts can look, but can\'t offer to supply.'**
  String get buyersViewOnly;

  /// Why there is no button after sending a request.
  ///
  /// In en, this message translates to:
  /// **'To change your request, withdraw it in My requests first.'**
  String get withdrawToChange;

  /// Why there is no button when every portion is covered.
  ///
  /// In en, this message translates to:
  /// **'Nothing is left to request here.'**
  String get nothingLeftToRequest;

  /// Button that sends a supply request.
  ///
  /// In en, this message translates to:
  /// **'Send request'**
  String get sendRequest;

  /// Message after sending.
  ///
  /// In en, this message translates to:
  /// **'Request sent'**
  String get requestSent;

  /// At the top of the request form.
  ///
  /// In en, this message translates to:
  /// **'{name} needs {quantity}, {when}'**
  String posterNeeds({
    required String name,
    required String quantity,
    required String when,
  });

  /// Above the list of portions.
  ///
  /// In en, this message translates to:
  /// **'Which portion can you supply?'**
  String get portionQuestion;

  /// No portion was chosen.
  ///
  /// In en, this message translates to:
  /// **'Choose which portion you\'d supply.'**
  String get choosePortion;

  /// Label of the quantity field.
  ///
  /// In en, this message translates to:
  /// **'Quantity'**
  String get quantityLabel;

  /// The quantity is empty.
  ///
  /// In en, this message translates to:
  /// **'Enter how much you can supply.'**
  String get enterSupplyQuantity;

  /// Label of the price field.
  ///
  /// In en, this message translates to:
  /// **'Your price'**
  String get yourPriceLabel;

  /// The price is empty.
  ///
  /// In en, this message translates to:
  /// **'Enter your price.'**
  String get enterPrice;

  /// Unit inside the price field.
  ///
  /// In en, this message translates to:
  /// **'Rs. per {unit}'**
  String rupeesPerUnit({required String unit});

  /// Label of the date field.
  ///
  /// In en, this message translates to:
  /// **'Delivery day'**
  String get deliveryDayLabel;

  /// Opens the fields that can be left empty.
  ///
  /// In en, this message translates to:
  /// **'More details'**
  String get moreDetails;

  /// Label of the note sent with a request.
  ///
  /// In en, this message translates to:
  /// **'Message'**
  String get messageLabel;

  /// What sending means, for a buyer's demand.
  ///
  /// In en, this message translates to:
  /// **'The buyer reviews your request. If they accept, it becomes an order for you.'**
  String get buyerReviews;

  /// What sending means, for a seller's or supplier's order.
  ///
  /// In en, this message translates to:
  /// **'They review your request. If they accept, you\'re added to their order as a supplier.'**
  String get orderOwnerReviews;

  /// Status of a request.
  ///
  /// In en, this message translates to:
  /// **'Accepted'**
  String get requestAccepted;

  /// Status of a request.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get requestRejected;

  /// Status of a request.
  ///
  /// In en, this message translates to:
  /// **'Withdrawn'**
  String get requestWithdrawn;

  /// Status of a request.
  ///
  /// In en, this message translates to:
  /// **'Cancelled'**
  String get requestCancelled;

  /// Such as 30 kg at Rs. 90.00 per kg.
  ///
  /// In en, this message translates to:
  /// **'{quantity} at {price}'**
  String quantityAtPrice({required String quantity, required String price});

  /// A request in which you offer to supply.
  ///
  /// In en, this message translates to:
  /// **'Supply {amount}'**
  String youSupply({required String amount});

  /// A request in which you ask for someone's produce.
  ///
  /// In en, this message translates to:
  /// **'Buy {amount}'**
  String youBuy({required String amount});

  /// Who a supply request went to, and the delivery day.
  ///
  /// In en, this message translates to:
  /// **'To {name}, on {day}'**
  String toOnDay({required String name, required String day});

  /// Whose produce was asked for, and the delivery day.
  ///
  /// In en, this message translates to:
  /// **'From {name}, on {day}'**
  String fromOnDay({required String name, required String day});

  /// My requests is empty.
  ///
  /// In en, this message translates to:
  /// **'No requests yet. Requests you send from Market appear here.'**
  String get requestsEmpty;

  /// Button that goes to the Market tab.
  ///
  /// In en, this message translates to:
  /// **'Open Market'**
  String get openMarket;

  /// A request that can't be found.
  ///
  /// In en, this message translates to:
  /// **'This request is no longer available.'**
  String get requestGone;

  /// Button that returns to the list.
  ///
  /// In en, this message translates to:
  /// **'Back to My requests'**
  String get backToRequests;

  /// Button.
  ///
  /// In en, this message translates to:
  /// **'Withdraw request'**
  String get withdrawRequest;

  /// Title of the confirmation.
  ///
  /// In en, this message translates to:
  /// **'Withdraw this request?'**
  String get withdrawTitle;

  /// What withdrawing a supply request does.
  ///
  /// In en, this message translates to:
  /// **'Your offer to supply {quantity} of {product} to {name} at {price}, on {day}, will be withdrawn.'**
  String withdrawSupplyFact({
    required String quantity,
    required String product,
    required String name,
    required String price,
    required String day,
  });

  /// What withdrawing a request on an offer does.
  ///
  /// In en, this message translates to:
  /// **'Your request to buy {quantity} of {product} from {name} at {price}, on {day}, will be withdrawn.'**
  String withdrawOfferFact({
    required String quantity,
    required String product,
    required String name,
    required String price,
    required String day,
  });

  /// Message after withdrawing.
  ///
  /// In en, this message translates to:
  /// **'Request withdrawn'**
  String get requestWithdrawnDone;

  /// Label before who a request went to.
  ///
  /// In en, this message translates to:
  /// **'To'**
  String get toLabel;

  /// Label before whose produce was asked for.
  ///
  /// In en, this message translates to:
  /// **'From'**
  String get fromLabel;

  /// Label before a portion's day.
  ///
  /// In en, this message translates to:
  /// **'Portion needed'**
  String get portionDueLabel;

  /// Label before where your part of an order stands.
  ///
  /// In en, this message translates to:
  /// **'On the order'**
  String get onTheOrderLabel;

  /// Label before when a request was sent.
  ///
  /// In en, this message translates to:
  /// **'Sent'**
  String get sentLabel;

  /// Heading over why a request was rejected.
  ///
  /// In en, this message translates to:
  /// **'Reason given'**
  String get reasonLabel;

  /// Heading over the note you sent.
  ///
  /// In en, this message translates to:
  /// **'Your message'**
  String get yourMessageLabel;

  /// Status of your part of an order.
  ///
  /// In en, this message translates to:
  /// **'Pending'**
  String get piecePending;

  /// Status of your part of an order.
  ///
  /// In en, this message translates to:
  /// **'Confirmed'**
  String get pieceConfirmed;

  /// Status of your part of an order.
  ///
  /// In en, this message translates to:
  /// **'Received'**
  String get pieceReceived;

  /// An accepted supply request on an order.
  ///
  /// In en, this message translates to:
  /// **'You\'re a supplier on their order.'**
  String get acceptedOntoOrder;

  /// An accepted supply request on a demand.
  ///
  /// In en, this message translates to:
  /// **'Added to the buyer\'s supplies. It\'s now one of your orders.'**
  String get acceptedAsOrder;

  /// An accepted request that was for a demand.
  ///
  /// In en, this message translates to:
  /// **'Added to your supplies.'**
  String get acceptedIntoSupplies;

  /// An accepted request that was for an order.
  ///
  /// In en, this message translates to:
  /// **'Added to your order.'**
  String get acceptedIntoOrder;

  /// An accepted request that was for stock.
  ///
  /// In en, this message translates to:
  /// **'Bought for your stock.'**
  String get acceptedIntoStock;

  /// A rejected request.
  ///
  /// In en, this message translates to:
  /// **'They rejected this request.'**
  String get theyRejected;

  /// A withdrawn request.
  ///
  /// In en, this message translates to:
  /// **'You withdrew this request.'**
  String get youWithdrew;

  /// Why a request was cancelled.
  ///
  /// In en, this message translates to:
  /// **'They removed the post, or the order closed.'**
  String get cancelledOrderClosed;

  /// Why a request was cancelled.
  ///
  /// In en, this message translates to:
  /// **'The buyer removed the post or stopped sharing it.'**
  String get cancelledNotShared;

  /// Why a request was cancelled.
  ///
  /// In en, this message translates to:
  /// **'The buyer withdrew the demand.'**
  String get cancelledDemandGone;

  /// A cancelled request.
  ///
  /// In en, this message translates to:
  /// **'This request was cancelled.'**
  String get cancelledGeneric;

  /// A pending request whose post closed.
  ///
  /// In en, this message translates to:
  /// **'The post has since closed.'**
  String get postSinceClosed;

  /// The farmer's crop failed.
  ///
  /// In en, this message translates to:
  /// **'Crop failed'**
  String get cropFailed;

  /// What to do about a failed crop.
  ///
  /// In en, this message translates to:
  /// **'The farmer\'s crop failed. Cancel, or find this elsewhere.'**
  String get cropFailedHelp;

  /// The harvest was smaller than what was sold.
  ///
  /// In en, this message translates to:
  /// **'Harvest short'**
  String get harvestShort;

  /// What to do about a short harvest.
  ///
  /// In en, this message translates to:
  /// **'The harvest came in below what was sold. Agree what will be delivered, or find the rest elsewhere.'**
  String get harvestShortHelp;

  /// A deal at risk for a reason this version doesn't know.
  ///
  /// In en, this message translates to:
  /// **'At risk'**
  String get dealAtRisk;

  /// What to do about it.
  ///
  /// In en, this message translates to:
  /// **'This deal is at risk. Check with them.'**
  String get dealAtRiskHelp;

  /// Tooltip of the button that removes a chosen day.
  ///
  /// In en, this message translates to:
  /// **'Clear date'**
  String get clearDate;

  /// Status of a crop.
  ///
  /// In en, this message translates to:
  /// **'Planned'**
  String get cropPlanned;

  /// Status of a crop.
  ///
  /// In en, this message translates to:
  /// **'Planted'**
  String get cropPlanted;

  /// Status of a crop.
  ///
  /// In en, this message translates to:
  /// **'Growing'**
  String get cropGrowing;

  /// Status of a crop.
  ///
  /// In en, this message translates to:
  /// **'Harvested'**
  String get cropHarvested;

  /// Status of a crop.
  ///
  /// In en, this message translates to:
  /// **'Failed'**
  String get cropFailedStatus;

  /// A crop that failed after part was sold.
  ///
  /// In en, this message translates to:
  /// **'Sold, crop failed'**
  String get soldCropFailed;

  /// What to do when buyers may not get what they bought.
  ///
  /// In en, this message translates to:
  /// **'{quantity} was sold before harvest. Cancel those orders or find it elsewhere.'**
  String cropRiskHelp({required String quantity});

  /// My produce is empty.
  ///
  /// In en, this message translates to:
  /// **'No crops yet. Add what you expect to grow.'**
  String get produceEmpty;

  /// Button and screen title.
  ///
  /// In en, this message translates to:
  /// **'Add crop'**
  String get addCrop;

  /// In a list of crops.
  ///
  /// In en, this message translates to:
  /// **'{quantity} expected'**
  String quantityExpected({required String quantity});

  /// In a list of crops.
  ///
  /// In en, this message translates to:
  /// **'{quantity} harvested'**
  String quantityHarvested({required String quantity});

  /// When a crop will be harvested: a day or a period.
  ///
  /// In en, this message translates to:
  /// **'Harvest {when}'**
  String harvestOn({required String when});

  /// When a crop was harvested.
  ///
  /// In en, this message translates to:
  /// **'Harvested {day}'**
  String harvestedOn({required String day});

  /// A crop that was deleted.
  ///
  /// In en, this message translates to:
  /// **'This crop is no longer in your list.'**
  String get cropGone;

  /// Button that returns to the list.
  ///
  /// In en, this message translates to:
  /// **'Back to My produce'**
  String get backToProduce;

  /// Button and screen title.
  ///
  /// In en, this message translates to:
  /// **'Update crop'**
  String get updateCrop;

  /// Label before the expected quantity.
  ///
  /// In en, this message translates to:
  /// **'Expected'**
  String get expectedLabel;

  /// Label before the harvested quantity.
  ///
  /// In en, this message translates to:
  /// **'Harvested'**
  String get harvestedLabel;

  /// Label.
  ///
  /// In en, this message translates to:
  /// **'Sold before harvest'**
  String get soldBeforeHarvestLabel;

  /// Label of the planting day.
  ///
  /// In en, this message translates to:
  /// **'Planting day'**
  String get plantingLabel;

  /// Label before when the crop will be harvested.
  ///
  /// In en, this message translates to:
  /// **'Harvest'**
  String get harvestLabel;

  /// Label of the day it was harvested.
  ///
  /// In en, this message translates to:
  /// **'Harvested on'**
  String get harvestedOnLabel;

  /// Label of the day it was planted.
  ///
  /// In en, this message translates to:
  /// **'Planted on'**
  String get plantedOnLabel;

  /// Label of where it grows.
  ///
  /// In en, this message translates to:
  /// **'Field or plot'**
  String get fieldLabel;

  /// Label before the lot code a harvest became.
  ///
  /// In en, this message translates to:
  /// **'Stock lot'**
  String get stockLotLabel;

  /// Heading over a crop's offers.
  ///
  /// In en, this message translates to:
  /// **'On the market'**
  String get onTheMarket;

  /// One offer of a crop.
  ///
  /// In en, this message translates to:
  /// **'{available} left at {price}, {taken} taken'**
  String offerSummary({
    required String available,
    required String price,
    required String taken,
  });

  /// Requests on an offer that haven't been answered.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 request awaiting you} other{{count} requests awaiting you}}'**
  String requestsAwaitingYou({required int count});

  /// Why a harvested crop can't be updated.
  ///
  /// In en, this message translates to:
  /// **'This crop is harvested. Its stock is under My stocks.'**
  String get cropIsHarvested;

  /// Label of the product field.
  ///
  /// In en, this message translates to:
  /// **'Product'**
  String get productLabel;

  /// Label of the unit choice.
  ///
  /// In en, this message translates to:
  /// **'Unit'**
  String get unitLabel;

  /// Label of the quantity field.
  ///
  /// In en, this message translates to:
  /// **'Expected harvest'**
  String get expectedHarvestLabel;

  /// Label of the first day of the harvest.
  ///
  /// In en, this message translates to:
  /// **'Harvest from'**
  String get harvestFromLabel;

  /// Label of the last day of the harvest.
  ///
  /// In en, this message translates to:
  /// **'Harvest until'**
  String get harvestUntilLabel;

  /// The product is empty.
  ///
  /// In en, this message translates to:
  /// **'Enter the product.'**
  String get enterProduct;

  /// The quantity is empty.
  ///
  /// In en, this message translates to:
  /// **'Enter how much you expect to harvest.'**
  String get enterExpected;

  /// No harvest day.
  ///
  /// In en, this message translates to:
  /// **'Choose when you expect to harvest.'**
  String get chooseHarvestDay;

  /// Message after adding.
  ///
  /// In en, this message translates to:
  /// **'Crop added'**
  String get cropAdded;

  /// The crop's current status.
  ///
  /// In en, this message translates to:
  /// **'Now: {status}'**
  String cropNow({required String status});

  /// Label of the quantity field.
  ///
  /// In en, this message translates to:
  /// **'How much you harvested'**
  String get harvestedQuantityLabel;

  /// Label of a short update about a crop.
  ///
  /// In en, this message translates to:
  /// **'Note'**
  String get noteLabel;

  /// Button.
  ///
  /// In en, this message translates to:
  /// **'Save status'**
  String get saveStatus;

  /// Button.
  ///
  /// In en, this message translates to:
  /// **'Record harvest'**
  String get recordHarvest;

  /// The quantity is empty.
  ///
  /// In en, this message translates to:
  /// **'Enter how much you harvested.'**
  String get enterHarvested;

  /// What recording a harvest does.
  ///
  /// In en, this message translates to:
  /// **'It goes into My stocks as a new lot, ready for its quality check. This can\'t be undone.'**
  String get harvestFact;

  /// What recording a harvest does to sales.
  ///
  /// In en, this message translates to:
  /// **'{quantity} was sold before harvest. Its offers close and those orders are filled from the lot.'**
  String harvestSoldFact({required String quantity});

  /// Title of the confirmation.
  ///
  /// In en, this message translates to:
  /// **'Record a short harvest?'**
  String get shortHarvestTitle;

  /// Message after saving a status.
  ///
  /// In en, this message translates to:
  /// **'Crop updated'**
  String get cropUpdated;

  /// Message after recording a harvest.
  ///
  /// In en, this message translates to:
  /// **'Harvest recorded as lot {lot}'**
  String harvestRecorded({required String lot});

  /// Title of the confirmation.
  ///
  /// In en, this message translates to:
  /// **'Mark this crop as failed?'**
  String get markFailedTitle;

  /// What marking a crop failed does.
  ///
  /// In en, this message translates to:
  /// **'{product} will show as failed.'**
  String markFailedFact({required String product});

  /// What happens to offers.
  ///
  /// In en, this message translates to:
  /// **'Its offers on the market close and pending requests are cancelled.'**
  String get markFailedOffers;

  /// What happens to sales.
  ///
  /// In en, this message translates to:
  /// **'{quantity} already sold stays as orders. Fill them from other stock or cancel them.'**
  String markFailedSold({required String quantity});

  /// Button.
  ///
  /// In en, this message translates to:
  /// **'Mark as failed'**
  String get markFailed;

  /// Heading above the ticks for who sees an offer
  ///
  /// In en, this message translates to:
  /// **'Who can see it'**
  String get whoCanSeeIt;

  /// A kind of account that can see an offer
  ///
  /// In en, this message translates to:
  /// **'Buyers'**
  String get audienceBuyers;

  /// A kind of account that can see an offer
  ///
  /// In en, this message translates to:
  /// **'Sellers'**
  String get audienceSellers;

  /// A kind of account that can see an offer
  ///
  /// In en, this message translates to:
  /// **'Suppliers'**
  String get audienceSuppliers;

  /// Nothing ticked
  ///
  /// In en, this message translates to:
  /// **'Tick at least one: buyers, sellers or suppliers.'**
  String get chooseAudience;

  /// Status of a saved offer nobody can see
  ///
  /// In en, this message translates to:
  /// **'Not on market'**
  String get offerNotOnMarket;

  /// Status of a closed offer
  ///
  /// In en, this message translates to:
  /// **'Closed'**
  String get offerClosed;

  /// Status of an offer with nothing left
  ///
  /// In en, this message translates to:
  /// **'Sold out'**
  String get offerSoldOut;

  /// Status of an offer past its last day
  ///
  /// In en, this message translates to:
  /// **'Expired'**
  String get offerExpired;

  /// Available from a day, with no last day
  ///
  /// In en, this message translates to:
  /// **'From {day}'**
  String fromDay({required String day});

  /// Offer in a list
  ///
  /// In en, this message translates to:
  /// **'{quantity} left at {price}'**
  String quantityLeftAt({required String quantity, required String price});

  /// My offers is empty
  ///
  /// In en, this message translates to:
  /// **'No offers yet. Offers you create appear here.'**
  String get offersEmpty;

  /// My offers is empty, for a supplier
  ///
  /// In en, this message translates to:
  /// **'No offers yet. Open a crop in My produce to sell it before harvest.'**
  String get offersEmptySupplier;

  /// Button on the empty offers list
  ///
  /// In en, this message translates to:
  /// **'Open My produce'**
  String get openProduce;

  /// The offer was not found
  ///
  /// In en, this message translates to:
  /// **'This offer is no longer in your list.'**
  String get offerGone;

  /// Button and screen title
  ///
  /// In en, this message translates to:
  /// **'Edit offer'**
  String get editOffer;

  /// Button putting an offer on sale
  ///
  /// In en, this message translates to:
  /// **'Add to market'**
  String get addToMarket;

  /// Title of the sheet asking who sees an offer
  ///
  /// In en, this message translates to:
  /// **'Add to the market?'**
  String get addToMarketTitle;

  /// What is about to go on sale
  ///
  /// In en, this message translates to:
  /// **'{quantity} of {product} at {price}.'**
  String offerFact({
    required String quantity,
    required String product,
    required String price,
  });

  /// Shown after an offer goes on sale
  ///
  /// In en, this message translates to:
  /// **'Added to the market'**
  String get offerAdded;

  /// Button putting a closed offer back on sale
  ///
  /// In en, this message translates to:
  /// **'Reopen offer'**
  String get reopenOffer;

  /// Confirmation title
  ///
  /// In en, this message translates to:
  /// **'Put it back on the market?'**
  String get reopenTitle;

  /// Shown after reopening
  ///
  /// In en, this message translates to:
  /// **'Back on the market'**
  String get offerReopened;

  /// Button taking an offer off sale
  ///
  /// In en, this message translates to:
  /// **'Close offer'**
  String get closeOffer;

  /// Confirmation title
  ///
  /// In en, this message translates to:
  /// **'Close this offer?'**
  String get closeOfferTitle;

  /// Confirmation of closing
  ///
  /// In en, this message translates to:
  /// **'{product} will no longer be on the market.'**
  String closeOfferFact({required String product});

  /// Confirmation of closing
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 request awaiting you is cancelled.} other{{count} requests awaiting you are cancelled.}}'**
  String closeOfferPending({required int count});

  /// Confirmation of closing
  ///
  /// In en, this message translates to:
  /// **'{quantity} already sold stays as orders.'**
  String closeOfferTaken({required String quantity});

  /// Shown after closing
  ///
  /// In en, this message translates to:
  /// **'Offer closed'**
  String get offerClosedDone;

  /// Why a pre-harvest offer cannot be reopened
  ///
  /// In en, this message translates to:
  /// **'The crop is harvested or failed, so this can\'t go on the market again.'**
  String get offerCropOver;

  /// Why an offer cannot be reopened
  ///
  /// In en, this message translates to:
  /// **'Its last day has passed. Change it to put this on the market again.'**
  String get offerPastLastDay;

  /// Why an offer cannot be reopened
  ///
  /// In en, this message translates to:
  /// **'Nothing is left. Raise the quantity to put this on the market again.'**
  String get offerNothingLeft;

  /// Label on an offer
  ///
  /// In en, this message translates to:
  /// **'Price'**
  String get priceLabel;

  /// Quantity still available
  ///
  /// In en, this message translates to:
  /// **'Left'**
  String get leftLabel;

  /// Quantity offered in all
  ///
  /// In en, this message translates to:
  /// **'Offered'**
  String get offeredLabel;

  /// Quantity already sold
  ///
  /// In en, this message translates to:
  /// **'Taken'**
  String get takenLabel;

  /// Label for the days an offer is on sale
  ///
  /// In en, this message translates to:
  /// **'Available'**
  String get availableLabel;

  /// Where the produce is
  ///
  /// In en, this message translates to:
  /// **'Location'**
  String get locationLabel;

  /// Who sees an offer
  ///
  /// In en, this message translates to:
  /// **'Seen by'**
  String get seenByLabel;

  /// Field label
  ///
  /// In en, this message translates to:
  /// **'Quantity to offer'**
  String get quantityOfferedLabel;

  /// Missing quantity
  ///
  /// In en, this message translates to:
  /// **'Enter how much to offer.'**
  String get enterOfferQuantity;

  /// Under the quantity of an offer being edited
  ///
  /// In en, this message translates to:
  /// **'{quantity} is already taken.'**
  String alreadyTaken({required String quantity});

  /// Why the quantity cannot be edited
  ///
  /// In en, this message translates to:
  /// **'Set aside from lot {lot}. Its quantity changes only in My stocks.'**
  String offerFromLot({required String lot});

  /// Field label
  ///
  /// In en, this message translates to:
  /// **'Available from'**
  String get availableFromLabel;

  /// Field label
  ///
  /// In en, this message translates to:
  /// **'Available until'**
  String get availableUntilLabel;

  /// Shown after editing
  ///
  /// In en, this message translates to:
  /// **'Offer saved'**
  String get offerSaved;

  /// Button and screen title
  ///
  /// In en, this message translates to:
  /// **'Sell before harvest'**
  String get sellBeforeHarvest;

  /// Under the sell form
  ///
  /// In en, this message translates to:
  /// **'People you pick can request part of it now. Accepting a request becomes an order you fill from the harvest.'**
  String get sellExplained;

  /// The offer was saved but publishing failed
  ///
  /// In en, this message translates to:
  /// **'Saved, but not on the market yet. {reason}'**
  String offerSavedOffMarket({required String reason});

  /// Row under More and screen title
  ///
  /// In en, this message translates to:
  /// **'Requests received'**
  String get navReceived;

  /// Requests received is empty
  ///
  /// In en, this message translates to:
  /// **'No requests yet. When someone sends you one, it appears here.'**
  String get receivedEmpty;

  /// Button when a request was not found
  ///
  /// In en, this message translates to:
  /// **'Back to Requests received'**
  String get backToReceived;

  /// A request to supply you
  ///
  /// In en, this message translates to:
  /// **'{name} offers {amount}'**
  String theyOffer({required String name, required String amount});

  /// A request to buy from your offer
  ///
  /// In en, this message translates to:
  /// **'{name} wants {amount}'**
  String theyWant({required String name, required String amount});

  /// Delivery day in a list
  ///
  /// In en, this message translates to:
  /// **'Delivery {day}'**
  String deliveryOn({required String day});

  /// Button
  ///
  /// In en, this message translates to:
  /// **'Accept request'**
  String get acceptRequest;

  /// Button
  ///
  /// In en, this message translates to:
  /// **'Reject request'**
  String get rejectRequest;

  /// Confirmation title
  ///
  /// In en, this message translates to:
  /// **'Accept this request?'**
  String get acceptTitle;

  /// What is being accepted
  ///
  /// In en, this message translates to:
  /// **'{quantity} of {product} from {name} at {price}, on {day}.'**
  String acceptFact({
    required String quantity,
    required String product,
    required String name,
    required String price,
    required String day,
  });

  /// Result of accepting a request to supply your demand
  ///
  /// In en, this message translates to:
  /// **'It is added to your supplies, and they get an order to fill.'**
  String get acceptAddsSupply;

  /// Result of accepting a request to supply your order
  ///
  /// In en, this message translates to:
  /// **'They are added to your order as a supplier.'**
  String get acceptAddsSupplier;

  /// Result of accepting a request on your offer
  ///
  /// In en, this message translates to:
  /// **'It becomes an order for you to fill.'**
  String get acceptMakesOrder;

  /// Result of accepting a purchase for stock
  ///
  /// In en, this message translates to:
  /// **'The quantity is theirs and comes off your offer.'**
  String get acceptSellsStock;

  /// Second confirmation title
  ///
  /// In en, this message translates to:
  /// **'Accept more than you need?'**
  String get acceptOverTitle;

  /// Button accepting more than needed
  ///
  /// In en, this message translates to:
  /// **'Accept anyway'**
  String get acceptAnyway;

  /// Shown after accepting
  ///
  /// In en, this message translates to:
  /// **'Request accepted'**
  String get requestAcceptedDone;

  /// Sheet title
  ///
  /// In en, this message translates to:
  /// **'Reject this request?'**
  String get rejectTitle;

  /// What is being rejected
  ///
  /// In en, this message translates to:
  /// **'{name}\'s request for {quantity} of {product} will be rejected.'**
  String rejectFact({
    required String name,
    required String quantity,
    required String product,
  });

  /// Field label in the reject sheet
  ///
  /// In en, this message translates to:
  /// **'Reason, shown to them'**
  String get rejectReasonLabel;

  /// Shown after rejecting
  ///
  /// In en, this message translates to:
  /// **'Request rejected'**
  String get requestRejectedDone;

  /// Warning on a request over what a demand needs
  ///
  /// In en, this message translates to:
  /// **'This is more than you still need to arrange.'**
  String get overDemand;

  /// Warning on a request over what an order needs
  ///
  /// In en, this message translates to:
  /// **'This is more than is left to assign on your order.'**
  String get overOrder;

  /// Warning on a request over what an offer has
  ///
  /// In en, this message translates to:
  /// **'This is more than is left on your offer. Raise its quantity, or reject.'**
  String get overOffer;

  /// When a request arrived
  ///
  /// In en, this message translates to:
  /// **'Received'**
  String get receivedLabel;

  /// Heading
  ///
  /// In en, this message translates to:
  /// **'Their message'**
  String get theirMessageLabel;

  /// Status explanation
  ///
  /// In en, this message translates to:
  /// **'You accepted this request.'**
  String get youAccepted;

  /// Status explanation
  ///
  /// In en, this message translates to:
  /// **'You rejected this request.'**
  String get youRejected;

  /// Status explanation
  ///
  /// In en, this message translates to:
  /// **'They withdrew this request.'**
  String get theyWithdrew;

  /// Status of a lot not checked yet
  ///
  /// In en, this message translates to:
  /// **'Awaiting inspection'**
  String get lotAwaitingInspection;

  /// Status of a lot close to best-before
  ///
  /// In en, this message translates to:
  /// **'Use soon'**
  String get lotUseSoon;

  /// Status of a lot with stock to spare
  ///
  /// In en, this message translates to:
  /// **'Extra'**
  String get lotExtra;

  /// Status of an expired lot, and the reason offered when discarding it
  ///
  /// In en, this message translates to:
  /// **'Past best-before'**
  String get lotPastBestBefore;

  /// Status of a lot with nothing left
  ///
  /// In en, this message translates to:
  /// **'Used up'**
  String get lotUsedUp;

  /// Quality of stock
  ///
  /// In en, this message translates to:
  /// **'Excellent'**
  String get qualityExcellent;

  /// Quality of stock, and the status of a lot in good order
  ///
  /// In en, this message translates to:
  /// **'Good'**
  String get qualityGood;

  /// Quality of stock
  ///
  /// In en, this message translates to:
  /// **'Fair'**
  String get qualityFair;

  /// Quality of stock
  ///
  /// In en, this message translates to:
  /// **'Poor'**
  String get qualityPoor;

  /// Stock taken out of a lot
  ///
  /// In en, this message translates to:
  /// **'Used'**
  String get releaseUsed;

  /// Stock taken out of a lot
  ///
  /// In en, this message translates to:
  /// **'Discarded'**
  String get releaseDiscarded;

  /// Stock taken out of a lot
  ///
  /// In en, this message translates to:
  /// **'Put on the market'**
  String get releaseMarket;

  /// One line of a lot history
  ///
  /// In en, this message translates to:
  /// **'{what}: {quantity}, {when}'**
  String releaseLine({
    required String what,
    required String quantity,
    required String when,
  });

  /// The lot was not found
  ///
  /// In en, this message translates to:
  /// **'This lot is no longer in your stock.'**
  String get lotGone;

  /// Button when a lot was not found
  ///
  /// In en, this message translates to:
  /// **'Back to My stocks'**
  String get backToStocks;

  /// Field for finding a lot by its code
  ///
  /// In en, this message translates to:
  /// **'Lot code'**
  String get findLotHint;

  /// The typed code matches no lot
  ///
  /// In en, this message translates to:
  /// **'No stock lot with that code.'**
  String get lotCodeUnknown;

  /// Button finding a lot by its code
  ///
  /// In en, this message translates to:
  /// **'Find lot'**
  String get findLot;

  /// My stocks is empty
  ///
  /// In en, this message translates to:
  /// **'No stock yet. Stock you harvest or receive appears here.'**
  String get stocksEmpty;

  /// How much is in a lot
  ///
  /// In en, this message translates to:
  /// **'{quantity} in {code}'**
  String quantityInLot({required String quantity, required String code});

  /// Line in a list of lots
  ///
  /// In en, this message translates to:
  /// **'Best before {day}'**
  String bestBeforeOn({required String day});

  /// Line in a list of lots
  ///
  /// In en, this message translates to:
  /// **'Stocked {day}'**
  String stockedOn({required String day});

  /// How much is left in a lot
  ///
  /// In en, this message translates to:
  /// **'{quantity} left'**
  String quantityLeft({required String quantity});

  /// Why a lot cannot be used yet
  ///
  /// In en, this message translates to:
  /// **'Record its quality and best-before to use or sell it.'**
  String get lotInspectFirst;

  /// A lot past best-before
  ///
  /// In en, this message translates to:
  /// **'It can\'t be used or sold. Discard it.'**
  String get lotExpiredHelp;

  /// A used up lot
  ///
  /// In en, this message translates to:
  /// **'Nothing is left in this lot.'**
  String get lotNothingLeft;

  /// Button and screen title
  ///
  /// In en, this message translates to:
  /// **'Inspect'**
  String get inspectLot;

  /// Button under an inspected lot
  ///
  /// In en, this message translates to:
  /// **'Change quality check'**
  String get changeInspection;

  /// Button and screen title
  ///
  /// In en, this message translates to:
  /// **'Sell'**
  String get sellStock;

  /// Button and screen title
  ///
  /// In en, this message translates to:
  /// **'Discard'**
  String get discardStock;

  /// Label
  ///
  /// In en, this message translates to:
  /// **'Lot code'**
  String get lotCodeLabel;

  /// Quantity that came into the lot
  ///
  /// In en, this message translates to:
  /// **'Delivered'**
  String get deliveredLabel;

  /// Day a lot came into stock
  ///
  /// In en, this message translates to:
  /// **'Stocked on'**
  String get stockedLabel;

  /// Label
  ///
  /// In en, this message translates to:
  /// **'Quality'**
  String get qualityLabelText;

  /// Label
  ///
  /// In en, this message translates to:
  /// **'Best before'**
  String get bestBeforeLabel;

  /// Day from which stock is spare to sell
  ///
  /// In en, this message translates to:
  /// **'Extra from'**
  String get sellFromLabel;

  /// Label
  ///
  /// In en, this message translates to:
  /// **'Storage place'**
  String get storageLabel;

  /// Label
  ///
  /// In en, this message translates to:
  /// **'Temperature'**
  String get temperatureLabel;

  /// Label
  ///
  /// In en, this message translates to:
  /// **'Moisture'**
  String get moistureLabel;

  /// Label
  ///
  /// In en, this message translates to:
  /// **'Checked by'**
  String get checkedByLabel;

  /// Unit of temperature
  ///
  /// In en, this message translates to:
  /// **'°C'**
  String get celsius;

  /// Unit of moisture
  ///
  /// In en, this message translates to:
  /// **'%'**
  String get percent;

  /// Heading
  ///
  /// In en, this message translates to:
  /// **'History'**
  String get lotHistory;

  /// Missing quality
  ///
  /// In en, this message translates to:
  /// **'Choose the quality.'**
  String get chooseQuality;

  /// Missing best-before
  ///
  /// In en, this message translates to:
  /// **'Choose the best-before day.'**
  String get chooseBestBefore;

  /// Button
  ///
  /// In en, this message translates to:
  /// **'Save check'**
  String get saveInspection;

  /// Shown after inspecting
  ///
  /// In en, this message translates to:
  /// **'Quality check saved'**
  String get inspectionSaved;

  /// Under the sell form
  ///
  /// In en, this message translates to:
  /// **'On sale from today until {day}. The quantity is set aside from this lot now.'**
  String sellLotExplained({required String day});

  /// Choice when discarding
  ///
  /// In en, this message translates to:
  /// **'Part of it'**
  String get discardPart;

  /// Choice when discarding
  ///
  /// In en, this message translates to:
  /// **'All of it'**
  String get discardEverything;

  /// Field label
  ///
  /// In en, this message translates to:
  /// **'How much to discard'**
  String get discardQuantityLabel;

  /// Field label for the reason of discarding
  ///
  /// In en, this message translates to:
  /// **'Why'**
  String get discardReasonLabel;

  /// Missing quantity
  ///
  /// In en, this message translates to:
  /// **'Enter how much to discard.'**
  String get enterDiscardQuantity;

  /// Missing reason
  ///
  /// In en, this message translates to:
  /// **'Say why it is discarded.'**
  String get enterDiscardReason;

  /// Confirmation title
  ///
  /// In en, this message translates to:
  /// **'Discard this stock?'**
  String get discardTitle;

  /// Confirmation
  ///
  /// In en, this message translates to:
  /// **'{quantity} of {product} from {code} will be discarded.'**
  String discardFact({
    required String quantity,
    required String product,
    required String code,
  });

  /// Confirmation
  ///
  /// In en, this message translates to:
  /// **'All the {product} left in {code} will be discarded.'**
  String discardAllFact({required String product, required String code});

  /// Confirmation
  ///
  /// In en, this message translates to:
  /// **'{quantity} still on the market comes off it and is discarded too. Requests waiting on it are cancelled.'**
  String discardMarketFact({required String quantity});

  /// Confirmation
  ///
  /// In en, this message translates to:
  /// **'This can\'t be undone.'**
  String get cannotBeUndone;

  /// Shown after discarding
  ///
  /// In en, this message translates to:
  /// **'Stock discarded'**
  String get discarded;

  /// Button on a harvested crop
  ///
  /// In en, this message translates to:
  /// **'Open its stock'**
  String get openStock;

  /// Order status
  ///
  /// In en, this message translates to:
  /// **'In progress'**
  String get orderInProgress;

  /// Order status
  ///
  /// In en, this message translates to:
  /// **'Ready'**
  String get orderReady;

  /// Order status
  ///
  /// In en, this message translates to:
  /// **'Delivered'**
  String get orderDelivered;

  /// Warning on an order the buyer no longer wants
  ///
  /// In en, this message translates to:
  /// **'Buyer cancelled'**
  String get orderNotWanted;

  /// Why an order is at risk
  ///
  /// In en, this message translates to:
  /// **'The buyer cancelled or removed this. Contact them, then cancel the order.'**
  String get orderBuyerCancelledHelp;

  /// Why an order is at risk
  ///
  /// In en, this message translates to:
  /// **'The seller cancelled this part of their order. Contact them, then cancel the order.'**
  String get orderPieceCancelledHelp;

  /// Why an order is at risk
  ///
  /// In en, this message translates to:
  /// **'The crop this was sold from failed. Source it elsewhere, or cancel.'**
  String get orderCropFailedHelp;

  /// Why an order is at risk
  ///
  /// In en, this message translates to:
  /// **'The harvest came in below what was sold. Agree what will be delivered, or source the rest elsewhere.'**
  String get orderHarvestShortHelp;

  /// Orders is empty
  ///
  /// In en, this message translates to:
  /// **'No orders yet. Orders appear here when a buyer accepts your request.'**
  String get ordersEmpty;

  /// Orders is empty, for a buyer
  ///
  /// In en, this message translates to:
  /// **'No orders yet. Orders appear here when you sell stock on the market.'**
  String get ordersEmptyBuyer;

  /// The order was not found
  ///
  /// In en, this message translates to:
  /// **'This order is no longer in your list.'**
  String get orderGone;

  /// Button when an order was not found
  ///
  /// In en, this message translates to:
  /// **'Back to Orders'**
  String get backToOrders;

  /// How much an order is for, and who
  ///
  /// In en, this message translates to:
  /// **'{quantity} for {name}'**
  String quantityFor({required String quantity, required String name});

  /// A supplier part of an order
  ///
  /// In en, this message translates to:
  /// **'{quantity} from {name}'**
  String quantityFrom({required String quantity, required String name});

  /// Line in a list of orders
  ///
  /// In en, this message translates to:
  /// **'Deliver {day}'**
  String deliverOn({required String day});

  /// Line in a list of orders
  ///
  /// In en, this message translates to:
  /// **'Deliver {day}, {quantity} to source'**
  String deliverOnShort({required String day, required String quantity});

  /// Line in a list of orders
  ///
  /// In en, this message translates to:
  /// **'Delivered {day}'**
  String deliveredOn({required String day});

  /// Who an order is for
  ///
  /// In en, this message translates to:
  /// **'For'**
  String get forLabel;

  /// Label
  ///
  /// In en, this message translates to:
  /// **'Phone'**
  String get phoneLabel;

  /// Label
  ///
  /// In en, this message translates to:
  /// **'Delivered on'**
  String get deliveredOnLabel;

  /// Label
  ///
  /// In en, this message translates to:
  /// **'Order value'**
  String get orderValueLabel;

  /// How much of an order is not covered
  ///
  /// In en, this message translates to:
  /// **'Still to source'**
  String get toSourceLabel;

  /// Under an order
  ///
  /// In en, this message translates to:
  /// **'All of it has to be sourced before it can be marked delivered.'**
  String get sourceBeforeDelivering;

  /// Heading
  ///
  /// In en, this message translates to:
  /// **'From suppliers'**
  String get fromSuppliers;

  /// Heading, when requests from suppliers are listed above
  ///
  /// In en, this message translates to:
  /// **'Supplier parts'**
  String get supplierParts;

  /// Heading
  ///
  /// In en, this message translates to:
  /// **'From your stock'**
  String get fromYourStock;

  /// Button and screen title
  ///
  /// In en, this message translates to:
  /// **'Assign stock'**
  String get assignStock;

  /// Button
  ///
  /// In en, this message translates to:
  /// **'Mark delivered'**
  String get markDelivered;

  /// Button
  ///
  /// In en, this message translates to:
  /// **'Mark ready'**
  String get markReady;

  /// Button
  ///
  /// In en, this message translates to:
  /// **'Cancel order'**
  String get cancelOrder;

  /// Confirmation title
  ///
  /// In en, this message translates to:
  /// **'Mark as delivered?'**
  String get deliverTitle;

  /// Confirmation
  ///
  /// In en, this message translates to:
  /// **'{quantity} of {product} to {name}.'**
  String deliverFact({
    required String quantity,
    required String product,
    required String name,
  });

  /// Confirmation
  ///
  /// In en, this message translates to:
  /// **'It is recorded as supplied for the buyer.'**
  String get deliverMarketFact;

  /// Confirmation
  ///
  /// In en, this message translates to:
  /// **'The seller confirms receiving it on their side.'**
  String get deliverPieceFact;

  /// Confirmation title
  ///
  /// In en, this message translates to:
  /// **'Cancel this order?'**
  String get cancelOrderTitle;

  /// Confirmation
  ///
  /// In en, this message translates to:
  /// **'The buyer\'s demand reopens for others to supply.'**
  String get cancelMarketFact;

  /// Confirmation
  ///
  /// In en, this message translates to:
  /// **'This part reopens on the seller\'s order.'**
  String get cancelPieceFact;

  /// Confirmation
  ///
  /// In en, this message translates to:
  /// **'Stock assigned to it goes back into your lots.'**
  String get cancelStockFact;

  /// Confirmation
  ///
  /// In en, this message translates to:
  /// **'Your suppliers\' parts are cancelled.'**
  String get cancelSuppliersFact;

  /// Shown after delivering
  ///
  /// In en, this message translates to:
  /// **'Marked as delivered'**
  String get orderDeliveredDone;

  /// Shown after marking ready
  ///
  /// In en, this message translates to:
  /// **'Marked as ready'**
  String get orderReadyDone;

  /// Shown after cancelling
  ///
  /// In en, this message translates to:
  /// **'Order cancelled'**
  String get orderCancelledDone;

  /// Above the assign form
  ///
  /// In en, this message translates to:
  /// **'{quantity} still to source, for {day}'**
  String stillToSource({required String quantity, required String day});

  /// Field label
  ///
  /// In en, this message translates to:
  /// **'How much to assign'**
  String get assignQuantityLabel;

  /// Button after changing the quantity
  ///
  /// In en, this message translates to:
  /// **'Show lots'**
  String get showLots;

  /// After changing the quantity
  ///
  /// In en, this message translates to:
  /// **'Show lots to see which would be used.'**
  String get showLotsHint;

  /// Heading
  ///
  /// In en, this message translates to:
  /// **'Lots to use'**
  String get lotsToUse;

  /// Not enough stock
  ///
  /// In en, this message translates to:
  /// **'Your stock covers only {covered} of {requested}.'**
  String stockCovers({required String covered, required String requested});

  /// No lots to assign
  ///
  /// In en, this message translates to:
  /// **'You have no stock that can be used for this order.'**
  String get noUsableStock;

  /// Lots left out
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 lot of this awaits its quality check and isn\'t used.} other{{count} lots of this await their quality check and aren\'t used.}}'**
  String lotsAwaitingCheck({required int count});

  /// Lots left out
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 lot will be past best-before by then and isn\'t used.} other{{count} lots will be past best-before by then and aren\'t used.}}'**
  String lotsTooOld({required int count});

  /// Button
  ///
  /// In en, this message translates to:
  /// **'Open My stocks'**
  String get openMyStocks;

  /// Button
  ///
  /// In en, this message translates to:
  /// **'Assign {quantity}'**
  String assignQuantity({required String quantity});

  /// Shown after assigning
  ///
  /// In en, this message translates to:
  /// **'Stock assigned'**
  String get stockAssigned;

  /// Home with nothing to do
  ///
  /// In en, this message translates to:
  /// **'Nothing needs you right now.'**
  String get homeEmpty;

  /// Heading on Home
  ///
  /// In en, this message translates to:
  /// **'Orders at risk'**
  String get homeAtRisk;

  /// Heading on Home
  ///
  /// In en, this message translates to:
  /// **'Purchases at risk'**
  String get homeDealsAtRisk;

  /// Heading on Home
  ///
  /// In en, this message translates to:
  /// **'Requests to answer'**
  String get homeToAnswer;

  /// Heading on Home
  ///
  /// In en, this message translates to:
  /// **'Orders to deliver'**
  String get homeOrdersDue;

  /// Heading on Home
  ///
  /// In en, this message translates to:
  /// **'Stock to look at'**
  String get homeStock;

  /// Row opening the whole list
  ///
  /// In en, this message translates to:
  /// **'All my requests'**
  String get allMyRequests;

  /// Row opening the whole list
  ///
  /// In en, this message translates to:
  /// **'All requests received'**
  String get allRequestsReceived;

  /// Row opening the whole list
  ///
  /// In en, this message translates to:
  /// **'All orders'**
  String get allOrders;

  /// Row opening the whole list
  ///
  /// In en, this message translates to:
  /// **'All stock'**
  String get allStocks;

  /// Heading on Home
  ///
  /// In en, this message translates to:
  /// **'Weather warnings'**
  String get homeAlerts;

  /// Heading on Home
  ///
  /// In en, this message translates to:
  /// **'Harvests coming up'**
  String get homeHarvests;

  /// Heading on Home: products the market is short of
  ///
  /// In en, this message translates to:
  /// **'Needed on the market'**
  String get homeNeeds;

  /// Row opening the whole list
  ///
  /// In en, this message translates to:
  /// **'All crops'**
  String get allCrops;

  /// Row opening the whole list
  ///
  /// In en, this message translates to:
  /// **'All needs'**
  String get allNeeds;

  /// Chip on a crop whose harvest period has passed
  ///
  /// In en, this message translates to:
  /// **'Overdue'**
  String get overdue;

  /// The earliest day a product is needed
  ///
  /// In en, this message translates to:
  /// **'Needed by {day}'**
  String neededBy({required String day});

  /// Weather warning
  ///
  /// In en, this message translates to:
  /// **'Heavy rain'**
  String get heavyRain;

  /// Weather warning
  ///
  /// In en, this message translates to:
  /// **'Extreme flood risk'**
  String get floodExtreme;

  /// Weather warning
  ///
  /// In en, this message translates to:
  /// **'Severe flood risk'**
  String get floodSevere;

  /// Weather warning: some flooding is possible
  ///
  /// In en, this message translates to:
  /// **'River above normal'**
  String get floodAboveNormal;

  /// A weather warning of a kind this version does not know
  ///
  /// In en, this message translates to:
  /// **'Warning'**
  String get weatherWarning;

  /// Unit of rain
  ///
  /// In en, this message translates to:
  /// **'mm'**
  String get millimetres;

  /// How much rain is forecast for a day
  ///
  /// In en, this message translates to:
  /// **'{amount} expected, {day}'**
  String rainExpected({required String amount, required String day});

  /// The river and first day of a flood warning
  ///
  /// In en, this message translates to:
  /// **'{river}, from {day}'**
  String riverFrom({required String river, required String day});

  /// Button on Home that opens the assistant
  ///
  /// In en, this message translates to:
  /// **'Ask'**
  String get askAssistant;

  /// Screen title
  ///
  /// In en, this message translates to:
  /// **'Assistant'**
  String get assistantTitle;

  /// Assistant before the first question
  ///
  /// In en, this message translates to:
  /// **'Ask about your orders, stock, crops, the market or the weather. The assistant reads your data but can\'t change anything.'**
  String get assistantIntro;

  /// Suggested question
  ///
  /// In en, this message translates to:
  /// **'What should I do first today?'**
  String get askWhatFirst;

  /// Suggested question
  ///
  /// In en, this message translates to:
  /// **'Which stock should I use soon?'**
  String get askStockToUse;

  /// Suggested question
  ///
  /// In en, this message translates to:
  /// **'What does the market need?'**
  String get askMarketNeeds;

  /// Hint in the text field
  ///
  /// In en, this message translates to:
  /// **'Ask a question'**
  String get askQuestionHint;

  /// Tooltip of the send button
  ///
  /// In en, this message translates to:
  /// **'Send question'**
  String get sendQuestion;

  /// Button that removes the conversation
  ///
  /// In en, this message translates to:
  /// **'Clear'**
  String get clearChat;

  /// Shown before the first words of an answer
  ///
  /// In en, this message translates to:
  /// **'Thinking'**
  String get assistantThinking;

  /// Shown while the assistant looks something up
  ///
  /// In en, this message translates to:
  /// **'Reading your data'**
  String get assistantReading;

  /// Under the question field
  ///
  /// In en, this message translates to:
  /// **'Answers can be wrong. Check important numbers.'**
  String get assistantCanBeWrong;

  /// Heading on Home, and screen title
  ///
  /// In en, this message translates to:
  /// **'Today\'s brief'**
  String get briefTitle;

  /// Shown until the first words arrive
  ///
  /// In en, this message translates to:
  /// **'Writing it now'**
  String get briefWriting;

  /// When the brief was written
  ///
  /// In en, this message translates to:
  /// **'Written by AI, {time}'**
  String briefWrittenAt({required String time});

  /// Brief screen with nothing to show
  ///
  /// In en, this message translates to:
  /// **'There is no brief right now.'**
  String get briefNone;

  /// Part of the brief
  ///
  /// In en, this message translates to:
  /// **'Market'**
  String get briefMarket;

  /// Part of the brief
  ///
  /// In en, this message translates to:
  /// **'Produce'**
  String get briefProduce;

  /// Part of the brief
  ///
  /// In en, this message translates to:
  /// **'Business'**
  String get briefBusiness;

  /// Part of the brief
  ///
  /// In en, this message translates to:
  /// **'Stocks'**
  String get briefStocks;

  /// Part of the brief
  ///
  /// In en, this message translates to:
  /// **'Weather'**
  String get briefWeather;

  /// Button that opens the assistant with a question
  ///
  /// In en, this message translates to:
  /// **'Ask about this'**
  String get askAboutBrief;

  /// What the button asks the assistant
  ///
  /// In en, this message translates to:
  /// **'Tell me more about today\'s brief. What should I do first?'**
  String get askAboutBriefQuestion;

  /// Button that asks for a new brief
  ///
  /// In en, this message translates to:
  /// **'Write again'**
  String get writeAgain;

  /// Empty produce market.
  ///
  /// In en, this message translates to:
  /// **'No produce is on sale right now. New offers appear here.'**
  String get produceMarketEmpty;

  /// Search found no produce.
  ///
  /// In en, this message translates to:
  /// **'No produce matching \"{query}\" is on sale right now.'**
  String produceMarketNoMatch({required String query});

  /// How much of an offer is left, and its price.
  ///
  /// In en, this message translates to:
  /// **'{quantity} available at {price}'**
  String availableAt({required String quantity, required String price});

  /// Who sells it; it can be had today.
  ///
  /// In en, this message translates to:
  /// **'{name}, available now'**
  String sellerAvailableNow({required String name});

  /// Who sells it, and the first day it can be had.
  ///
  /// In en, this message translates to:
  /// **'{name}, from {day}'**
  String sellerFromDay({required String name, required String day});

  /// Who sells a crop that is not harvested yet.
  ///
  /// In en, this message translates to:
  /// **'{name}, harvest from {day}'**
  String sellerHarvestFrom({required String name, required String day});

  /// Value for a crop sold before harvest.
  ///
  /// In en, this message translates to:
  /// **'Not harvested yet, due from {day}'**
  String notHarvestedYet({required String day});

  /// Button and title: ask for some of an offer.
  ///
  /// In en, this message translates to:
  /// **'Request produce'**
  String get requestProduce;

  /// Above the choice of an order or own stock.
  ///
  /// In en, this message translates to:
  /// **'What\'s it for?'**
  String get requestForQuestion;

  /// Choice: buy into your stock, not for an order.
  ///
  /// In en, this message translates to:
  /// **'My own stock'**
  String get myOwnStock;

  /// An order that the produce could go to.
  ///
  /// In en, this message translates to:
  /// **'{product} for {name}'**
  String orderFor({required String product, required String name});

  /// What that order lacks, and when it is due.
  ///
  /// In en, this message translates to:
  /// **'{quantity} still to arrange, deliver {day}'**
  String orderStillOpen({required String quantity, required String day});

  /// Above the request form.
  ///
  /// In en, this message translates to:
  /// **'{name} has {quantity} at {price}'**
  String sellerHas({
    required String name,
    required String quantity,
    required String price,
  });

  /// Quantity was left empty.
  ///
  /// In en, this message translates to:
  /// **'Enter how much you want.'**
  String get enterRequestQuantity;

  /// Under the delivery day.
  ///
  /// In en, this message translates to:
  /// **'That\'s outside the days it\'s offered. You can still send it.'**
  String get outsideOfferDays;

  /// Under the form.
  ///
  /// In en, this message translates to:
  /// **'{name} reviews your request. If accepted, you buy it for your own stock at this price.'**
  String sellerReviewsStock({required String name});

  /// Under the form.
  ///
  /// In en, this message translates to:
  /// **'{name} reviews your request. If accepted, they join your order as a supplier at this price.'**
  String sellerReviewsOrder({required String name});

  /// Progress of an order.
  ///
  /// In en, this message translates to:
  /// **'{sourced} of {total} sourced'**
  String sourcedOf({required String sourced, required String total});

  /// Heading above the ways to source what an order lacks.
  ///
  /// In en, this message translates to:
  /// **'Get the rest'**
  String get getTheRest;

  /// Button and title: record a supplier for part of an order.
  ///
  /// In en, this message translates to:
  /// **'Add supplier'**
  String get addSupplier;

  /// Button: let others offer to supply the rest of an order.
  ///
  /// In en, this message translates to:
  /// **'Ask the market'**
  String get askTheMarket;

  /// Before an order goes on the market.
  ///
  /// In en, this message translates to:
  /// **'Others can see that you need {quantity} of {product}, and offer to supply it.'**
  String askMarketFact({required String quantity, required String product});

  /// The order is on the market.
  ///
  /// In en, this message translates to:
  /// **'On the market, seen by: {audience}'**
  String onMarketFor({required String audience});

  /// Label of a field.
  ///
  /// In en, this message translates to:
  /// **'Supplier\'s name'**
  String get supplierNameLabel;

  /// The day you collect from the supplier.
  ///
  /// In en, this message translates to:
  /// **'Pickup day'**
  String get pickupDayLabel;

  /// Label of the price paid to a supplier.
  ///
  /// In en, this message translates to:
  /// **'You pay'**
  String get youPayLabel;

  /// The name is empty.
  ///
  /// In en, this message translates to:
  /// **'Enter the supplier\'s name.'**
  String get enterSupplierName;

  /// The quantity is empty.
  ///
  /// In en, this message translates to:
  /// **'Enter how much they supply.'**
  String get enterPieceQuantity;

  /// Shown after saving.
  ///
  /// In en, this message translates to:
  /// **'Supplier added'**
  String get supplierAdded;

  /// What a supplier is paid for their part.
  ///
  /// In en, this message translates to:
  /// **'You pay {price}'**
  String youPayPrice({required String price});

  /// Tab of My stocks.
  ///
  /// In en, this message translates to:
  /// **'In stock'**
  String get stocksInStockTab;

  /// Tab of My stocks.
  ///
  /// In en, this message translates to:
  /// **'Incoming'**
  String get stocksIncomingTab;

  /// No incoming supply.
  ///
  /// In en, this message translates to:
  /// **'Nothing on its way. What you buy for stock and what suppliers owe your orders shows here.'**
  String get incomingEmpty;

  /// When incoming supply is due and what for.
  ///
  /// In en, this message translates to:
  /// **'{day}, order for {name}'**
  String dueForOrder({required String day, required String name});

  /// When incoming supply is due.
  ///
  /// In en, this message translates to:
  /// **'{day}, for your stock'**
  String dueForStock({required String day});

  /// When your crop is due.
  ///
  /// In en, this message translates to:
  /// **'{day}, your own crop'**
  String dueOwnCrop({required String day});

  /// A crop not harvested yet.
  ///
  /// In en, this message translates to:
  /// **'{quantity} expected'**
  String cropExpected({required String quantity});

  /// Title and button for taking in a delivery.
  ///
  /// In en, this message translates to:
  /// **'Receive'**
  String get receiveSupply;

  /// Choice when receiving.
  ///
  /// In en, this message translates to:
  /// **'Into my stock'**
  String get receiveIntoStock;

  /// Choice when receiving.
  ///
  /// In en, this message translates to:
  /// **'Straight to the buyer'**
  String get receiveDirect;

  /// What receiving into stock does.
  ///
  /// In en, this message translates to:
  /// **'It gets a lot code. Check its quality next.'**
  String get receiveStockFact;

  /// What receiving into stock does for an order.
  ///
  /// In en, this message translates to:
  /// **'It gets a lot code, and what the order needs is set aside from it. Check its quality next.'**
  String get receiveOrderStockFact;

  /// What sending straight to the buyer does.
  ///
  /// In en, this message translates to:
  /// **'It goes to {name} with the order and doesn\'t enter your stock.'**
  String receiveDirectFact({required String name});

  /// Field label.
  ///
  /// In en, this message translates to:
  /// **'How much arrived'**
  String get arrivedLabel;

  /// The quantity is empty.
  ///
  /// In en, this message translates to:
  /// **'Enter how much arrived.'**
  String get enterArrived;

  /// Field label.
  ///
  /// In en, this message translates to:
  /// **'Price you pay'**
  String get pricePaidLabel;

  /// The price is empty.
  ///
  /// In en, this message translates to:
  /// **'Enter the price you pay.'**
  String get enterPricePaid;

  /// Shown after receiving into stock.
  ///
  /// In en, this message translates to:
  /// **'Received as {code}.'**
  String receivedAsLot({required String code});

  /// Shown after receiving an order's supply into stock.
  ///
  /// In en, this message translates to:
  /// **'Received as {code}. {quantity} set aside for {name}.'**
  String receivedForOrder({
    required String code,
    required String quantity,
    required String name,
  });

  /// Shown after receiving straight to the buyer.
  ///
  /// In en, this message translates to:
  /// **'Received. Deliver it with the order.'**
  String get receivedDirectDone;

  /// Button on a supplier's part of an order.
  ///
  /// In en, this message translates to:
  /// **'Receive from {name}'**
  String receiveFrom({required String name});

  /// The delivery is not in the list.
  ///
  /// In en, this message translates to:
  /// **'This delivery isn\'t waiting to be received.'**
  String get incomingGone;

  /// Button and title for adding a demand.
  ///
  /// In en, this message translates to:
  /// **'New demand'**
  String get newDemand;

  /// Demands is empty.
  ///
  /// In en, this message translates to:
  /// **'No demands yet. Add what you need, and let others offer to supply it.'**
  String get demandsEmpty;

  /// How much is needed and when.
  ///
  /// In en, this message translates to:
  /// **'{quantity}, {when}'**
  String demandNeed({required String quantity, required String when});

  /// Demand status.
  ///
  /// In en, this message translates to:
  /// **'Not supplied'**
  String get demandNotSupplied;

  /// Demand status.
  ///
  /// In en, this message translates to:
  /// **'Partly supplied'**
  String get demandPartly;

  /// Demand status.
  ///
  /// In en, this message translates to:
  /// **'Fulfilled'**
  String get demandFulfilled;

  /// Demand status.
  ///
  /// In en, this message translates to:
  /// **'Over-supplied'**
  String get demandOver;

  /// Supply status.
  ///
  /// In en, this message translates to:
  /// **'Pending'**
  String get supplyPending;

  /// Supply status.
  ///
  /// In en, this message translates to:
  /// **'Agreed'**
  String get supplyAgreed;

  /// Supply status.
  ///
  /// In en, this message translates to:
  /// **'Supplied'**
  String get supplySupplied;

  /// Quantity marked supplied.
  ///
  /// In en, this message translates to:
  /// **'Delivered so far'**
  String get suppliedSoFarLabel;

  /// Heading for a demand's supplies.
  ///
  /// In en, this message translates to:
  /// **'Who is supplying'**
  String get whoIsSupplying;

  /// Supplies failed to load.
  ///
  /// In en, this message translates to:
  /// **'Couldn\'t load who is supplying.'**
  String get suppliesFailed;

  /// Heading for a demand's market state.
  ///
  /// In en, this message translates to:
  /// **'Market'**
  String get marketTitle;

  /// Demand not published.
  ///
  /// In en, this message translates to:
  /// **'Only you can see this. Add it to the market so others can offer to supply it.'**
  String get demandNotOnMarket;

  /// Demand post closed.
  ///
  /// In en, this message translates to:
  /// **'No longer on the market: all of it is arranged.'**
  String get demandClosedOnMarket;

  /// Fact in the publish sheet.
  ///
  /// In en, this message translates to:
  /// **'Others will see that you need {product}, and how much is still to arrange.'**
  String demandMarketFact({required String product});

  /// Shown after publishing.
  ///
  /// In en, this message translates to:
  /// **'Added to the market'**
  String get addedToMarket;

  /// Label above the period choices.
  ///
  /// In en, this message translates to:
  /// **'When do you need it?'**
  String get periodQuestion;

  /// Daily demand.
  ///
  /// In en, this message translates to:
  /// **'On one day'**
  String get periodDay;

  /// Weekly demand.
  ///
  /// In en, this message translates to:
  /// **'Over a week'**
  String get periodWeek;

  /// Monthly demand.
  ///
  /// In en, this message translates to:
  /// **'Over a month'**
  String get periodMonth;

  /// Date field for a daily demand.
  ///
  /// In en, this message translates to:
  /// **'Day'**
  String get dayNeededLabel;

  /// Date field for a weekly demand.
  ///
  /// In en, this message translates to:
  /// **'First day of the week'**
  String get weekStartLabel;

  /// Date field for a monthly demand.
  ///
  /// In en, this message translates to:
  /// **'Any day in the month'**
  String get monthLabel;

  /// Quantity field.
  ///
  /// In en, this message translates to:
  /// **'How much you need'**
  String get quantityNeededLabel;

  /// Product list with nothing chosen.
  ///
  /// In en, this message translates to:
  /// **'Choose a product'**
  String get chooseProductHint;

  /// No product chosen.
  ///
  /// In en, this message translates to:
  /// **'Choose a product.'**
  String get chooseProduct;

  /// No quantity.
  ///
  /// In en, this message translates to:
  /// **'Enter how much you need.'**
  String get enterNeeded;

  /// A buyer without products.
  ///
  /// In en, this message translates to:
  /// **'You have no products yet. Add them on the web portal, then come back.'**
  String get noProducts;

  /// Button that saves a demand.
  ///
  /// In en, this message translates to:
  /// **'Add demand'**
  String get saveDemand;

  /// Shown after saving.
  ///
  /// In en, this message translates to:
  /// **'Demand added'**
  String get demandAdded;

  /// Demand not found.
  ///
  /// In en, this message translates to:
  /// **'This demand isn\'t there any more.'**
  String get demandGone;

  /// Button when a demand was not found.
  ///
  /// In en, this message translates to:
  /// **'Back to Demands'**
  String get backToDemands;

  /// Above a buyer's choice of demand.
  ///
  /// In en, this message translates to:
  /// **'Which demand is it for?'**
  String get whichDemandQuestion;

  /// What a demand or portion lacks, and when it is wanted.
  ///
  /// In en, this message translates to:
  /// **'{quantity} still needed, {when}'**
  String demandStillNeeds({required String quantity, required String when});

  /// No demand was chosen.
  ///
  /// In en, this message translates to:
  /// **'Choose which demand this is for.'**
  String get chooseDemand;

  /// A buyer has nothing the produce could go to.
  ///
  /// In en, this message translates to:
  /// **'You have no demand in {unit} that still needs supply.'**
  String noDemandForOffer({required String unit});

  /// Under the form, for a buyer.
  ///
  /// In en, this message translates to:
  /// **'{name} reviews your request. If accepted, it is added to your demand\'s supplies at this price.'**
  String sellerReviewsDemand({required String name});

  /// A buyer's incoming tab is empty.
  ///
  /// In en, this message translates to:
  /// **'Nothing on its way. Supplies for your demands show here.'**
  String get deliveriesEmpty;

  /// The day a supply is due.
  ///
  /// In en, this message translates to:
  /// **'Expected {day}'**
  String expectedOn({required String day});

  /// Label of the arrival date.
  ///
  /// In en, this message translates to:
  /// **'Day it arrived'**
  String get arrivedOnLabel;

  /// What receiving does, for a buyer.
  ///
  /// In en, this message translates to:
  /// **'It goes into your stock, ready for its quality check. If a different amount arrived, change it on the web portal first.'**
  String get buyerReceiveFact;

  /// Received, but the new lot couldn't be loaded.
  ///
  /// In en, this message translates to:
  /// **'Received. Check it in My stocks.'**
  String get receivedCheckStocks;

  /// Group of rows under More.
  ///
  /// In en, this message translates to:
  /// **'Requests'**
  String get moreRequests;

  /// Group of rows under More.
  ///
  /// In en, this message translates to:
  /// **'Selling and stock'**
  String get moreSelling;

  /// Group of rows under More.
  ///
  /// In en, this message translates to:
  /// **'Settings'**
  String get moreSettings;

  /// Heading on the profile.
  ///
  /// In en, this message translates to:
  /// **'Account'**
  String get profileAccountSection;

  /// Heading on the profile.
  ///
  /// In en, this message translates to:
  /// **'Security'**
  String get profileSecuritySection;

  /// Opens the form for name and email.
  ///
  /// In en, this message translates to:
  /// **'Edit profile'**
  String get editProfile;

  /// The list of notifications, and the bell on Home.
  ///
  /// In en, this message translates to:
  /// **'Notifications'**
  String get notificationsTitle;

  /// Spoken name of the bell when some are unread.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{Notifications, 1 unread} other{Notifications, {count} unread}}'**
  String notificationsUnread({required int count});

  /// On the bell when more than 99 are unread.
  ///
  /// In en, this message translates to:
  /// **'99+'**
  String get notificationsManyUnread;

  /// Empty notifications list.
  ///
  /// In en, this message translates to:
  /// **'No notifications. Requests, answers, deliveries and reminders show here.'**
  String get notificationsEmpty;

  /// Marks an unread notification.
  ///
  /// In en, this message translates to:
  /// **'New'**
  String get notificationNew;

  /// Button under the notifications.
  ///
  /// In en, this message translates to:
  /// **'Mark all as read'**
  String get notificationsReadAll;

  /// Button at the end of the notifications.
  ///
  /// In en, this message translates to:
  /// **'Show older'**
  String get notificationsOlder;

  /// Screen with a switch for each kind of notification.
  ///
  /// In en, this message translates to:
  /// **'Notification settings'**
  String get notificationSettingsTitle;

  /// No notification categories.
  ///
  /// In en, this message translates to:
  /// **'There is nothing to switch on or off.'**
  String get notificationSettingsEmpty;

  /// Notification category.
  ///
  /// In en, this message translates to:
  /// **'New requests'**
  String get notificationCategoryNewRequest;

  /// What the category covers.
  ///
  /// In en, this message translates to:
  /// **'Someone asks to supply you or to buy from you'**
  String get notificationCategoryNewRequestDetail;

  /// Notification category.
  ///
  /// In en, this message translates to:
  /// **'Answers to my requests'**
  String get notificationCategoryAnswer;

  /// What the category covers.
  ///
  /// In en, this message translates to:
  /// **'Your requests are accepted, rejected or closed'**
  String get notificationCategoryAnswerDetail;

  /// Notification category.
  ///
  /// In en, this message translates to:
  /// **'Order changes'**
  String get notificationCategoryOrderChange;

  /// What the category covers.
  ///
  /// In en, this message translates to:
  /// **'The other side cancels something'**
  String get notificationCategoryOrderChangeDetail;

  /// Notification category.
  ///
  /// In en, this message translates to:
  /// **'Crop problems'**
  String get notificationCategoryCropProblem;

  /// What the category covers.
  ///
  /// In en, this message translates to:
  /// **'A crop you asked for fails or comes in short'**
  String get notificationCategoryCropProblemDetail;

  /// Notification category.
  ///
  /// In en, this message translates to:
  /// **'Deliveries'**
  String get notificationCategoryDelivery;

  /// What the category covers.
  ///
  /// In en, this message translates to:
  /// **'Something is marked delivered or received'**
  String get notificationCategoryDeliveryDetail;

  /// Notification category.
  ///
  /// In en, this message translates to:
  /// **'Reminders'**
  String get notificationCategoryReminder;

  /// What the category covers.
  ///
  /// In en, this message translates to:
  /// **'Orders and deliveries due, harvests, stock near best-before'**
  String get notificationCategoryReminderDetail;

  /// Notification heading.
  ///
  /// In en, this message translates to:
  /// **'Offer to supply'**
  String get notificationSupplyRequestReceived;

  /// Notification detail.
  ///
  /// In en, this message translates to:
  /// **'{name} offers {quantity} of {product}'**
  String notificationSupplyRequestReceivedBody({
    required String name,
    required String quantity,
    required String product,
  });

  /// Notification heading.
  ///
  /// In en, this message translates to:
  /// **'Request for your produce'**
  String get notificationOfferRequestReceived;

  /// Notification detail.
  ///
  /// In en, this message translates to:
  /// **'{name} wants {quantity} of {product}'**
  String notificationOfferRequestReceivedBody({
    required String name,
    required String quantity,
    required String product,
  });

  /// Notification heading.
  ///
  /// In en, this message translates to:
  /// **'Request accepted'**
  String get notificationRequestAccepted;

  /// Notification detail.
  ///
  /// In en, this message translates to:
  /// **'{name} accepted {quantity} of {product}'**
  String notificationRequestAcceptedBody({
    required String name,
    required String quantity,
    required String product,
  });

  /// Notification heading.
  ///
  /// In en, this message translates to:
  /// **'Request rejected'**
  String get notificationRequestRejected;

  /// Notification detail.
  ///
  /// In en, this message translates to:
  /// **'{name} rejected {quantity} of {product}'**
  String notificationRequestRejectedBody({
    required String name,
    required String quantity,
    required String product,
  });

  /// Notification heading.
  ///
  /// In en, this message translates to:
  /// **'Request closed'**
  String get notificationRequestClosed;

  /// Notification detail.
  ///
  /// In en, this message translates to:
  /// **'{name} is no longer taking your request for {quantity} of {product}'**
  String notificationRequestClosedBody({
    required String name,
    required String quantity,
    required String product,
  });

  /// Notification heading.
  ///
  /// In en, this message translates to:
  /// **'Order cancelled'**
  String get notificationOrderCancelled;

  /// Notification detail.
  ///
  /// In en, this message translates to:
  /// **'{name} won\'t supply {quantity} of {product}'**
  String notificationOrderCancelledBody({
    required String name,
    required String quantity,
    required String product,
  });

  /// Notification heading.
  ///
  /// In en, this message translates to:
  /// **'Supply cancelled'**
  String get notificationSupplyCancelled;

  /// Notification detail.
  ///
  /// In en, this message translates to:
  /// **'{name} no longer wants {quantity} of {product}'**
  String notificationSupplyCancelledBody({
    required String name,
    required String quantity,
    required String product,
  });

  /// Notification heading.
  ///
  /// In en, this message translates to:
  /// **'Part of an order cancelled'**
  String get notificationPartCancelled;

  /// Notification detail.
  ///
  /// In en, this message translates to:
  /// **'{name} cancelled {quantity} of {product}'**
  String notificationPartCancelledBody({
    required String name,
    required String quantity,
    required String product,
  });

  /// Notification heading.
  ///
  /// In en, this message translates to:
  /// **'Crop failed'**
  String get notificationCropFailed;

  /// Notification detail.
  ///
  /// In en, this message translates to:
  /// **'{name}\'s {product} crop failed. You asked for {quantity}'**
  String notificationCropFailedBody({
    required String name,
    required String quantity,
    required String product,
  });

  /// Notification heading.
  ///
  /// In en, this message translates to:
  /// **'Harvest came in short'**
  String get notificationCropShort;

  /// Notification detail.
  ///
  /// In en, this message translates to:
  /// **'{name} harvested less {product} than was sold. You asked for {quantity}'**
  String notificationCropShortBody({
    required String name,
    required String quantity,
    required String product,
  });

  /// Notification heading.
  ///
  /// In en, this message translates to:
  /// **'Marked delivered'**
  String get notificationDelivered;

  /// Notification detail.
  ///
  /// In en, this message translates to:
  /// **'{name} delivered {quantity} of {product}'**
  String notificationDeliveredBody({
    required String name,
    required String quantity,
    required String product,
  });

  /// Notification heading.
  ///
  /// In en, this message translates to:
  /// **'Marked received'**
  String get notificationReceived;

  /// Notification detail.
  ///
  /// In en, this message translates to:
  /// **'{name} received {quantity} of {product}'**
  String notificationReceivedBody({
    required String name,
    required String quantity,
    required String product,
  });

  /// Reminder heading.
  ///
  /// In en, this message translates to:
  /// **'Order due'**
  String get notificationOrderDue;

  /// Reminder detail.
  ///
  /// In en, this message translates to:
  /// **'{quantity} of {product}, due {day}'**
  String notificationOrderDueBody({
    required String quantity,
    required String product,
    required String day,
  });

  /// Reminder heading.
  ///
  /// In en, this message translates to:
  /// **'Delivery due'**
  String get notificationDeliveryDue;

  /// Reminder detail.
  ///
  /// In en, this message translates to:
  /// **'{quantity} of {product} from {name}, due {day}'**
  String notificationDeliveryDueBody({
    required String name,
    required String quantity,
    required String product,
    required String day,
  });

  /// Reminder heading.
  ///
  /// In en, this message translates to:
  /// **'Harvest coming up'**
  String get notificationHarvestDue;

  /// Reminder detail.
  ///
  /// In en, this message translates to:
  /// **'{product}, from {day}'**
  String notificationHarvestDueBody({
    required String product,
    required String day,
  });

  /// Reminder heading.
  ///
  /// In en, this message translates to:
  /// **'Stock near best-before'**
  String get notificationStockExpiring;

  /// Reminder detail.
  ///
  /// In en, this message translates to:
  /// **'{quantity} of {product}, best before {day}'**
  String notificationStockExpiringBody({
    required String quantity,
    required String product,
    required String day,
  });

  /// Heading for a kind of notification added after this version.
  ///
  /// In en, this message translates to:
  /// **'Update'**
  String get notificationOther;

  /// A notification with the reason the other side gave.
  ///
  /// In en, this message translates to:
  /// **'{what}. Reason: {reason}'**
  String notificationWithReason({required String what, required String reason});

  /// Title of one market need.
  ///
  /// In en, this message translates to:
  /// **'Need'**
  String get detailNeed;

  /// Title of one offer on the market.
  ///
  /// In en, this message translates to:
  /// **'Produce for sale'**
  String get detailMarketOffer;

  /// Title of one of your offers.
  ///
  /// In en, this message translates to:
  /// **'Offer'**
  String get detailOffer;

  /// Title of one demand.
  ///
  /// In en, this message translates to:
  /// **'Demand'**
  String get detailDemand;

  /// Title of one crop.
  ///
  /// In en, this message translates to:
  /// **'Crop'**
  String get detailCrop;

  /// Title of one request, sent or received.
  ///
  /// In en, this message translates to:
  /// **'Request'**
  String get detailRequest;

  /// Title of one lot of stock.
  ///
  /// In en, this message translates to:
  /// **'Stock lot'**
  String get detailLot;

  /// Title of one order.
  ///
  /// In en, this message translates to:
  /// **'Order'**
  String get detailOrder;

  /// Heading for what happened today.
  ///
  /// In en, this message translates to:
  /// **'Today'**
  String get today;

  /// Heading for what happened yesterday.
  ///
  /// In en, this message translates to:
  /// **'Yesterday'**
  String get yesterday;

  /// Tab of Market: every product's demand against what's for sale. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Products'**
  String get marketProductsTab;

  /// Tab of Market: open needs and orders to supply. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Demands & orders'**
  String get marketDemandsTab;

  /// Tab of Market: stock buyers and sellers have for sale. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Stocks'**
  String get marketStocksTab;

  /// Tab of Market: produce suppliers have grown. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Produced'**
  String get marketProducedTab;

  /// Market's Products tab is empty.
  ///
  /// In en, this message translates to:
  /// **'Nothing is on the market yet.'**
  String get productsEmpty;

  /// No product on Products matches the search.
  ///
  /// In en, this message translates to:
  /// **'No product matching \"{query}\" is on the market.'**
  String productsNoMatch({required String query});

  /// Market's Stocks tab is empty.
  ///
  /// In en, this message translates to:
  /// **'No stock is on sale right now. New offers appear here.'**
  String get stockMarketEmpty;

  /// No stock on Market's Stocks tab matches the search.
  ///
  /// In en, this message translates to:
  /// **'No stock matching \"{query}\" is on sale right now.'**
  String stockMarketNoMatch({required String query});

  /// A product's balance: not enough, even with what's coming.
  ///
  /// In en, this message translates to:
  /// **'Short'**
  String get balanceShort;

  /// A product's balance: enough once coming supply arrives.
  ///
  /// In en, this message translates to:
  /// **'Covered later'**
  String get balanceCoveredLater;

  /// A product's balance: enough for sale right now.
  ///
  /// In en, this message translates to:
  /// **'Covered'**
  String get balanceCovered;

  /// A product's balance: for sale or coming, but nobody is asking.
  ///
  /// In en, this message translates to:
  /// **'Supply only'**
  String get balanceSupplyOnly;

  /// How short a product is. {quantity} has its unit.
  ///
  /// In en, this message translates to:
  /// **'Short by {quantity}'**
  String verdictShort({required String quantity});

  /// A product covered once coming supply arrives. {day} is the first day it arrives.
  ///
  /// In en, this message translates to:
  /// **'Covered once supply arrives, from {day}'**
  String verdictCoveredLaterFrom({required String day});

  /// A product covered once coming supply arrives.
  ///
  /// In en, this message translates to:
  /// **'Covered once supply arrives'**
  String get verdictCoveredLater;

  /// A product covered now. {quantity} has its unit.
  ///
  /// In en, this message translates to:
  /// **'Covered, {quantity} spare for sale'**
  String verdictCovered({required String quantity});

  /// A product for sale that nobody wants yet.
  ///
  /// In en, this message translates to:
  /// **'Nobody asking yet'**
  String get verdictNoDemand;

  /// Under a product on Market: how much is wanted, for sale and coming. Each has its unit.
  ///
  /// In en, this message translates to:
  /// **'Wanted {needed} · For sale {forSale} · Coming {coming}'**
  String productAmounts({
    required String needed,
    required String forSale,
    required String coming,
  });

  /// Tab of Orders: orders you deliver. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'To fill'**
  String get ordersToFillTab;

  /// Tab of Orders: what you bought on the market. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Placed by me'**
  String get ordersPlacedTab;

  /// Orders' Placed by me tab is empty.
  ///
  /// In en, this message translates to:
  /// **'Nothing yet. Requests you send on other sellers\' stock or suppliers\' produce appear here once accepted.'**
  String get placedEmpty;

  /// Something you bought for your own stock.
  ///
  /// In en, this message translates to:
  /// **'Bought for stock'**
  String get placedForStock;

  /// Something you bought for stock and put on the market.
  ///
  /// In en, this message translates to:
  /// **'Listed in My stocks'**
  String get placedListed;

  /// Something you bought that was taken off its order.
  ///
  /// In en, this message translates to:
  /// **'Removed from the order'**
  String get placedRemoved;

  /// Tab of My stocks. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Allocate'**
  String get stocksAllocateTab;

  /// Tab of My stocks. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Released'**
  String get stocksReleasedTab;

  /// Tab of My stocks. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Extra'**
  String get stocksExtraTab;

  /// Tab of My stocks. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Waste'**
  String get stocksWasteTab;

  /// Tab of My stocks. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Outgoing'**
  String get stocksOutgoingTab;

  /// Tab of My stocks: what you've put on the market. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'On market'**
  String get stocksOnMarketTab;

  /// My stocks' Allocate tab, until the app has it.
  ///
  /// In en, this message translates to:
  /// **'Allocating stock to your needs isn\'t in the app yet. Use the web portal for now.'**
  String get allocateInPortal;

  /// My stocks' Released tab is empty, for buyers.
  ///
  /// In en, this message translates to:
  /// **'Nothing released yet. Stock you allocate on the web portal appears here.'**
  String get releasedEmpty;

  /// How much stock a release took. {quantity} has its unit.
  ///
  /// In en, this message translates to:
  /// **'{quantity} released'**
  String releasedFact({required String quantity});

  /// Under a release: its code and the day it was for.
  ///
  /// In en, this message translates to:
  /// **'{code} · for {day}'**
  String releaseNeededOn({required String code, required String day});

  /// My stocks' Extra tab is empty.
  ///
  /// In en, this message translates to:
  /// **'No extra stock, and nothing past its best-before.'**
  String get extraEmpty;

  /// My stocks' Waste tab is empty.
  ///
  /// In en, this message translates to:
  /// **'Nothing wasted.'**
  String get wasteEmpty;

  /// Under waste: the day it was wasted.
  ///
  /// In en, this message translates to:
  /// **'Wasted on {day}'**
  String wastedOn({required String day});

  /// My stocks' Outgoing tab is empty.
  ///
  /// In en, this message translates to:
  /// **'No orders waiting to go out.'**
  String get outgoingEmpty;

  /// My stocks' Released tab is empty, for sellers and suppliers.
  ///
  /// In en, this message translates to:
  /// **'No orders delivered yet.'**
  String get deliveredEmpty;

  /// Button on a chart that opens its exact values.
  ///
  /// In en, this message translates to:
  /// **'Numbers'**
  String get chartNumbers;

  /// A week in a chart's numbers.
  ///
  /// In en, this message translates to:
  /// **'Week of {day}'**
  String chartWeekOf({required String day});

  /// A product and its unit, in a chart's legend.
  ///
  /// In en, this message translates to:
  /// **'{product} ({unit})'**
  String productInUnit({required String product, required String unit});

  /// Heading of Home's market charts. The same as on the web portal's home page.
  ///
  /// In en, this message translates to:
  /// **'Market'**
  String get chartsMarket;

  /// Heading of Home's produce charts, for suppliers.
  ///
  /// In en, this message translates to:
  /// **'Produce'**
  String get chartsProduce;

  /// Heading of Home's business charts.
  ///
  /// In en, this message translates to:
  /// **'Business'**
  String get chartsBusiness;

  /// Heading of Home's stock charts.
  ///
  /// In en, this message translates to:
  /// **'Stocks'**
  String get chartsStocks;

  /// Home's market charts have nothing to show.
  ///
  /// In en, this message translates to:
  /// **'Nothing on the market yet. Demand posts and offers show up here as people post them.'**
  String get chartsMarketEmpty;

  /// Home's produce charts have nothing to show.
  ///
  /// In en, this message translates to:
  /// **'No produce planned yet. Crops you plan under My produce show up here.'**
  String get chartsProduceEmpty;

  /// Home's business charts have nothing to show, for sellers and suppliers.
  ///
  /// In en, this message translates to:
  /// **'No stock yet. Once you buy stock or receive supplies, what it costs, earns and wastes shows up here.'**
  String get chartsBusinessEmpty;

  /// Home's business charts have nothing to show, for buyers.
  ///
  /// In en, this message translates to:
  /// **'No stock yet. Once supplies are accepted, what they cost, earn and waste shows up here.'**
  String get chartsBusinessEmptyBuyer;

  /// Home's stock charts have nothing to show.
  ///
  /// In en, this message translates to:
  /// **'No stock recorded yet. Stock you receive into My stocks shows up here.'**
  String get chartsStocksEmpty;

  /// A market figure on Home.
  ///
  /// In en, this message translates to:
  /// **'Products in demand'**
  String get chartsProductsInDemand;

  /// A market figure on Home: products without enough, even with what's coming.
  ///
  /// In en, this message translates to:
  /// **'Short of supply'**
  String get chartsShortOfSupply;

  /// A market figure on Home.
  ///
  /// In en, this message translates to:
  /// **'Offers for sale now'**
  String get chartsOffersForSale;

  /// A market figure on Home.
  ///
  /// In en, this message translates to:
  /// **'Offers coming to market'**
  String get chartsOffersComing;

  /// A produce figure on Home: planned, planted or growing.
  ///
  /// In en, this message translates to:
  /// **'Crops growing'**
  String get chartsCropsGrowing;

  /// A produce figure on Home.
  ///
  /// In en, this message translates to:
  /// **'Crops at risk'**
  String get chartsCropsAtRisk;

  /// A produce figure on Home.
  ///
  /// In en, this message translates to:
  /// **'Next harvest'**
  String get chartsNextHarvest;

  /// The next harvest on Home.
  ///
  /// In en, this message translates to:
  /// **'{product}, {day}'**
  String chartsNextHarvestValue({required String product, required String day});

  /// A figure on Home with nothing to show.
  ///
  /// In en, this message translates to:
  /// **'None'**
  String get chartsNone;

  /// A business figure on Home.
  ///
  /// In en, this message translates to:
  /// **'Paid for stock'**
  String get chartsPaid;

  /// A business figure on Home.
  ///
  /// In en, this message translates to:
  /// **'Earned on the market'**
  String get chartsEarned;

  /// A business figure on Home: earned minus what the sold stock cost.
  ///
  /// In en, this message translates to:
  /// **'Market profit'**
  String get chartsProfit;

  /// A business figure on Home.
  ///
  /// In en, this message translates to:
  /// **'Lost to waste'**
  String get chartsLostToWaste;

  /// A business figure on Home: agreed and pending.
  ///
  /// In en, this message translates to:
  /// **'To pay for incoming'**
  String get chartsToPay;

  /// Chart title. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Demand vs supply'**
  String get chartDemandVsSupply;

  /// How to read the demand vs supply chart.
  ///
  /// In en, this message translates to:
  /// **'The most wanted products: what\'s needed, for sale now and coming. Each is in its product\'s unit.'**
  String get chartDemandVsSupplyHelp;

  /// The demand vs supply chart is empty.
  ///
  /// In en, this message translates to:
  /// **'Nobody is asking for anything right now.'**
  String get chartDemandVsSupplyEmpty;

  /// Chart title. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Market balance'**
  String get chartMarketBalance;

  /// How to read the market balance chart.
  ///
  /// In en, this message translates to:
  /// **'How many products are short, covered later, covered, or for sale with nobody asking.'**
  String get chartMarketBalanceHelp;

  /// Chart title. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Coming vs needed, week by week'**
  String get chartWeekly;

  /// How to read the weekly chart.
  ///
  /// In en, this message translates to:
  /// **'In {unit}, the unit most of the market trades in. Needs already due count in this week.'**
  String chartWeeklyHelp({required String unit});

  /// The weekly chart is empty.
  ///
  /// In en, this message translates to:
  /// **'Nothing coming or needed yet.'**
  String get chartWeeklyEmpty;

  /// Chart series.
  ///
  /// In en, this message translates to:
  /// **'Needed'**
  String get chartNeeded;

  /// Chart series.
  ///
  /// In en, this message translates to:
  /// **'For sale now'**
  String get chartForSaleNow;

  /// Chart series.
  ///
  /// In en, this message translates to:
  /// **'Coming'**
  String get chartComing;

  /// Chart title. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Harvest pipeline by product'**
  String get chartPipeline;

  /// How to read the harvest pipeline chart.
  ///
  /// In en, this message translates to:
  /// **'How much of each crop still to harvest is sold ahead, and what\'s harvested so far. Each bar is in its product\'s unit.'**
  String get chartPipelineHelp;

  /// The harvest pipeline chart is empty.
  ///
  /// In en, this message translates to:
  /// **'No crops to show yet.'**
  String get chartPipelineEmpty;

  /// Chart series.
  ///
  /// In en, this message translates to:
  /// **'Sold ahead'**
  String get chartSoldAhead;

  /// Chart series.
  ///
  /// In en, this message translates to:
  /// **'Not sold yet'**
  String get chartNotSoldYet;

  /// Chart series.
  ///
  /// In en, this message translates to:
  /// **'Harvested'**
  String get chartHarvested;

  /// Chart title. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'8-week harvest outlook'**
  String get chartOutlook;

  /// How to read the harvest outlook chart.
  ///
  /// In en, this message translates to:
  /// **'What you expect to harvest each week. Each product is in its own unit.'**
  String get chartOutlookHelp;

  /// The harvest outlook chart is empty.
  ///
  /// In en, this message translates to:
  /// **'No harvests in the next 8 weeks.'**
  String get chartOutlookEmpty;

  /// Chart title. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Where the money went'**
  String get chartMoney;

  /// How to read the money chart.
  ///
  /// In en, this message translates to:
  /// **'What you paid for stock: still in stock, used, on the market, sold or wasted.'**
  String get chartMoneyHelp;

  /// The money chart is empty.
  ///
  /// In en, this message translates to:
  /// **'Nothing paid for yet.'**
  String get chartMoneyEmpty;

  /// Chart title. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Top products by spend'**
  String get chartSpend;

  /// How to read the spend chart.
  ///
  /// In en, this message translates to:
  /// **'What you paid for each product, and where it went.'**
  String get chartSpendHelp;

  /// The spend chart is empty.
  ///
  /// In en, this message translates to:
  /// **'No products yet.'**
  String get chartSpendEmpty;

  /// A product's total in the spend chart's numbers.
  ///
  /// In en, this message translates to:
  /// **'Paid'**
  String get chartPaid;

  /// Chart series.
  ///
  /// In en, this message translates to:
  /// **'In stock'**
  String get chartInStock;

  /// Chart series.
  ///
  /// In en, this message translates to:
  /// **'Used'**
  String get chartUsed;

  /// Chart series.
  ///
  /// In en, this message translates to:
  /// **'On market'**
  String get chartOnMarket;

  /// Chart series.
  ///
  /// In en, this message translates to:
  /// **'Sold'**
  String get chartSold;

  /// Chart series.
  ///
  /// In en, this message translates to:
  /// **'Wasted'**
  String get chartWasted;

  /// Chart series.
  ///
  /// In en, this message translates to:
  /// **'Incoming'**
  String get chartIncoming;

  /// Chart title. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Stock by product'**
  String get chartStockByProduct;

  /// How to read the stock chart.
  ///
  /// In en, this message translates to:
  /// **'What happened to what you received, and what\'s still coming. Each bar is in its product\'s unit.'**
  String get chartStockByProductHelp;

  /// Chart title. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Waste by product'**
  String get chartWaste;

  /// How to read the waste chart.
  ///
  /// In en, this message translates to:
  /// **'The share of what you received that was discarded or expired.'**
  String get chartWasteHelp;

  /// The waste chart is empty.
  ///
  /// In en, this message translates to:
  /// **'No waste recorded.'**
  String get chartWasteEmpty;

  /// Title of the weather sheet.
  ///
  /// In en, this message translates to:
  /// **'Weather'**
  String get weatherTitle;

  /// Read out for Home's weather button.
  ///
  /// In en, this message translates to:
  /// **'Weather at {place}: {degrees}. Show every place.'**
  String weatherAt({required String place, required String degrees});

  /// A temperature in Celsius.
  ///
  /// In en, this message translates to:
  /// **'{degrees}°'**
  String weatherDegrees({required int degrees});

  /// A temperature that isn't known.
  ///
  /// In en, this message translates to:
  /// **'–°'**
  String get weatherNoTemperature;

  /// The weather at a place now, such as '29°, Light rain'.
  ///
  /// In en, this message translates to:
  /// **'{degrees}, {description}'**
  String weatherNow({required String degrees, required String description});

  /// Under a place's weather.
  ///
  /// In en, this message translates to:
  /// **'{percent}% chance of rain'**
  String weatherRainChance({required int percent});

  /// A place whose weather couldn't be had.
  ///
  /// In en, this message translates to:
  /// **'Weather unavailable'**
  String get weatherUnavailable;

  /// The phone's position, in the weather sheet.
  ///
  /// In en, this message translates to:
  /// **'Where you are'**
  String get weatherHere;

  /// Your default place, in the weather sheet.
  ///
  /// In en, this message translates to:
  /// **'Default'**
  String get weatherDefault;

  /// Button that asks for the phone's position.
  ///
  /// In en, this message translates to:
  /// **'Show the weather where you are'**
  String get weatherUseHere;

  /// The person didn't allow the phone's position.
  ///
  /// In en, this message translates to:
  /// **'Without your location, the weather shows only for your saved places.'**
  String get weatherDenied;

  /// The person chose never to allow the phone's position.
  ///
  /// In en, this message translates to:
  /// **'Location is not allowed for AgriSync. Allow it in the phone\'s settings to see the weather where you are.'**
  String get weatherBlocked;

  /// The phone's location is off.
  ///
  /// In en, this message translates to:
  /// **'Location is turned off on this phone. Turn it on to see the weather where you are.'**
  String get weatherLocationOff;

  /// Opens the app's page in the phone's settings.
  ///
  /// In en, this message translates to:
  /// **'Open settings'**
  String get openPhoneSettings;

  /// The weather sheet with no saved locations.
  ///
  /// In en, this message translates to:
  /// **'You have no saved places yet. Add your farm, shop or store to see their weather here.'**
  String get weatherNoPlaces;

  /// When the weather was fetched.
  ///
  /// In en, this message translates to:
  /// **'Updated {time}'**
  String weatherUpdated({required String time});

  /// Opens Locations, with none saved. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Add locations'**
  String get weatherAddPlaces;

  /// Opens Locations. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Manage locations'**
  String get weatherManagePlaces;

  /// How many products, in the market balance chart's numbers.
  ///
  /// In en, this message translates to:
  /// **'Products'**
  String get chartProductCount;

  /// A sum of money, in a chart's numbers.
  ///
  /// In en, this message translates to:
  /// **'Amount'**
  String get chartAmount;

  /// A percentage in a chart's numbers.
  ///
  /// In en, this message translates to:
  /// **'{percent}%'**
  String chartPercent({required num percent});

  /// Locations with none saved.
  ///
  /// In en, this message translates to:
  /// **'No saved places yet. Add your farm, shop or store to see the weather there.'**
  String get locationsEmpty;

  /// Button and title: add a saved place.
  ///
  /// In en, this message translates to:
  /// **'Add location'**
  String get addLocation;

  /// Title of the form that changes a saved place.
  ///
  /// In en, this message translates to:
  /// **'Edit location'**
  String get editLocation;

  /// Chip on your default location.
  ///
  /// In en, this message translates to:
  /// **'Default'**
  String get locationDefault;

  /// A saved place's name, such as 'Home farm'.
  ///
  /// In en, this message translates to:
  /// **'Name'**
  String get locationNameLabel;

  /// Hint in the location name field.
  ///
  /// In en, this message translates to:
  /// **'Such as Home farm'**
  String get locationNameHint;

  /// First line of a saved place's address.
  ///
  /// In en, this message translates to:
  /// **'Address'**
  String get addressLine1Label;

  /// Second line of a saved place's address.
  ///
  /// In en, this message translates to:
  /// **'Address line 2'**
  String get addressLine2Label;

  /// A province of Sri Lanka.
  ///
  /// In en, this message translates to:
  /// **'Province'**
  String get provinceLabel;

  /// A district of Sri Lanka.
  ///
  /// In en, this message translates to:
  /// **'District'**
  String get districtLabel;

  /// A city of Sri Lanka.
  ///
  /// In en, this message translates to:
  /// **'City'**
  String get cityLabel;

  /// Above the map in the location form.
  ///
  /// In en, this message translates to:
  /// **'Place on the map'**
  String get locationMapLabel;

  /// Under the map in the location form.
  ///
  /// In en, this message translates to:
  /// **'Tap the map or drag the pin to where the place is. The city, district and province are filled from the pin.'**
  String get locationMapHelp;

  /// Instead of the map when this build has no map key.
  ///
  /// In en, this message translates to:
  /// **'The map isn\'t set up in this version. Use where you are now, or choose the city: the place is then its centre.'**
  String get locationNoMap;

  /// Puts the pin at the phone's position.
  ///
  /// In en, this message translates to:
  /// **'Use where I am now'**
  String get locationUseHere;

  /// The phone gave no position.
  ///
  /// In en, this message translates to:
  /// **'Your position couldn\'t be found. Try again, or mark the place yourself.'**
  String get locationNotFound;

  /// Location permission refused in the location form.
  ///
  /// In en, this message translates to:
  /// **'Without your location, mark the place on the map or choose the city.'**
  String get locationDenied;

  /// Location permission refused for good, in the location form.
  ///
  /// In en, this message translates to:
  /// **'Location is not allowed for AgriSync. Allow it in the phone\'s settings, or mark the place yourself.'**
  String get locationBlocked;

  /// Phone location off, in the location form.
  ///
  /// In en, this message translates to:
  /// **'Location is turned off on this phone. Turn it on, or mark the place yourself.'**
  String get locationOff;

  /// Form error.
  ///
  /// In en, this message translates to:
  /// **'Enter a name for the place.'**
  String get enterLocationName;

  /// Form error.
  ///
  /// In en, this message translates to:
  /// **'Enter the address.'**
  String get enterAddress;

  /// Form error.
  ///
  /// In en, this message translates to:
  /// **'Choose the province, district and city.'**
  String get chooseCity;

  /// Snackbar after adding a place.
  ///
  /// In en, this message translates to:
  /// **'Location added'**
  String get locationAdded;

  /// Snackbar after editing a place.
  ///
  /// In en, this message translates to:
  /// **'Changes saved'**
  String get locationSaved;

  /// Makes this place your default.
  ///
  /// In en, this message translates to:
  /// **'Make default'**
  String get makeDefaultLocation;

  /// Snackbar after changing the default.
  ///
  /// In en, this message translates to:
  /// **'{name} is your default location now.'**
  String defaultLocationChanged({required String name});

  /// Deletes a saved place.
  ///
  /// In en, this message translates to:
  /// **'Delete location'**
  String get deleteLocation;

  /// Confirm sheet title.
  ///
  /// In en, this message translates to:
  /// **'Delete {name}?'**
  String deleteLocationTitle({required String name});

  /// Confirm sheet fact.
  ///
  /// In en, this message translates to:
  /// **'It won\'t show in the weather any more.'**
  String get deleteLocationFact;

  /// Confirm sheet fact when deleting the default.
  ///
  /// In en, this message translates to:
  /// **'Your oldest other location becomes the default.'**
  String get deleteDefaultFact;

  /// Snackbar after deleting a place.
  ///
  /// In en, this message translates to:
  /// **'Location deleted'**
  String get locationDeleted;

  /// Location form when the regions fail to load.
  ///
  /// In en, this message translates to:
  /// **'The list of cities couldn\'t be loaded.'**
  String get regionsFailed;

  /// Form error: no position.
  ///
  /// In en, this message translates to:
  /// **'Mark the place on the map, or use where you are now.'**
  String get choosePlace;

  /// Opened a location that no longer exists.
  ///
  /// In en, this message translates to:
  /// **'This location was deleted.'**
  String get locationGone;

  /// Button back to the list of locations.
  ///
  /// In en, this message translates to:
  /// **'Back to locations'**
  String get backToLocations;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['en'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'en':
      return AppLocalizationsEn();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
