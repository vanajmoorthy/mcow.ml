require("dotenv").config();

const express = require("express");
const app = express();
const mongoose = require("mongoose");
const favicon = require("serve-favicon");
const rateLimit = require("express-rate-limit");
const passport = require("passport");
const localStrategy = require("passport-local").Strategy;
const session = require("cookie-session");
const bcrypt = require("bcrypt");
const User = require("./models/User");
const flash = require("req-flash");

mongoose.connect(process.env.DB_URI).catch((error) => console.error(error));

const apiLimiter = rateLimit({
	windowMs: 60 * 1000,
	max: 10,
	message: "Too many requests from this IP, please try again after a minute",
});

app.use("/shorten", apiLimiter);
app.use(
	session({
		secret: process.env.SECRET,
		resave: false,
		saveUninitialized: true,
	})
);
// Passport 0.6+ calls req.session.regenerate() and req.session.save() on
// login/logout, which cookie-session does not provide. Shim them so the
// session is cleared on regenerate (preventing session fixation).
app.use((req, res, next) => {
	const sess = req.session;
	if (sess && !sess.regenerate) {
		Object.defineProperty(sess, "regenerate", {
			value: (cb) => {
				for (const key of Object.keys(sess)) {
					delete sess[key];
				}
				cb();
			},
		});
	}
	if (sess && !sess.save) {
		Object.defineProperty(sess, "save", { value: (cb) => cb() });
	}
	next();
});
app.use(express.urlencoded({ extended: false }));
app.use(express.static(__dirname + "/public"));
app.use(express.json());
app.use(flash());

//Passport
app.use(passport.initialize());
app.use(passport.session());

passport.serializeUser((user, done) => {
	done(null, user.id);
});

passport.deserializeUser((id, done) => {
	User.findById(id)
		.then((user) => done(null, user))
		.catch((err) => done(err));
});

passport.use(
	new localStrategy(
		{ usernameField: "email", passwordField: "password" },
		(email, password, done) => {
			User.findOne({ email: String(email) }).then((user) => {
				if (!user) {
					return done(null, false, {
						message: "This email is does not exist",
					});
				}

				bcrypt.compare(password, user.password, (err, res) => {
					if (err) {
						return done(err);
					}

					if (res === false) {
						return done(null, false, {
							message: "Incorrect password",
						});
					}

					return done(null, user);
				});
			}, done);
		}
	)
);

app.set("view engine", "ejs");
app.set("views", "./views");

// Comment
require("./routes")(app);

const PORT = process.env.PORT || 3000;
app.listen(PORT, console.log(`Server started on port ${PORT}`));
