import React, { useState } from "react";
import Button from "react-bootstrap/Button";
import Spinner from "react-bootstrap/Spinner";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z0-9]{2,}$/i;

const INITIAL_STATE = {
  name: "",
  email: "",
  igname: "",
  message: "",
};

export const Contact = (props) => {
  const [form, setForm] = useState(INITIAL_STATE);
  // "idle" | "sending" | "success" | "error"
  const [status, setStatus] = useState("idle");
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState("");

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => (prev[name] ? { ...prev, [name]: "" } : prev));
  };

  const validate = () => {
    const errors = {};
    if (form.name.trim() === "") errors.name = "Please enter your name.";
    if (form.email.trim() === "") errors.email = "Please enter your email.";
    else if (!EMAIL_RE.test(form.email.trim())) errors.email = "Please enter a valid email address.";
    if (form.igname.trim() === "") errors.igname = "Please enter your Instagram handle.";
    if (form.message.trim() === "") errors.message = "Please tell us about your event.";
    return errors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setStatus("error");
      return;
    }

    setStatus("sending");
    setApiError("");

    try {
      const response = await fetch("/api/booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          igname: form.igname.trim(),
          message: form.message.trim(),
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (response.ok && data.ok) {
        setStatus("success");
        setForm(INITIAL_STATE);
      } else {
        if (data.errors) {
          setFieldErrors(data.errors);
        }
        setApiError(data.error || "Something went wrong. Please try again or email us directly.");
        setStatus("error");
      }
    } catch (err) {
      console.error("Booking request failed:", err);
      setApiError("Network error — your request could not be sent. Please try again or email us directly.");
      setStatus("error");
    }
  };

  return (
    <div>
      <div id="contact">
        <div className="container">
          <div className="col-md-8">
            <div className="row">
              <div className="section-title">
                <h2>Bookings &amp; Information</h2>
                <p>For all Booking Inquiries Please fill out the form below.</p>
              </div>

              {status === "success" && (
                <div className="alert alert-success text-center" role="status">
                  <h4>Thank You!</h4>
                  <p>Your booking request has been sent. We&rsquo;ll be in touch soon.</p>
                </div>
              )}

              {status === "error" && apiError && (
                <div className="alert alert-danger" role="alert">
                  {apiError}
                </div>
              )}

              {status !== "success" && (
                <form name="sentMessage" validate onSubmit={handleSubmit} noValidate>
                  <div className="form-group">
                    <textarea
                      name="message"
                      id="message"
                      className={`form-control ${fieldErrors.message ? "is-invalid" : ""}`}
                      rows="4"
                      placeholder="Event details (date, location, type of event)"
                      required
                      value={form.message}
                      onChange={handleChange}
                      disabled={status === "sending"}
                    ></textarea>
                    {fieldErrors.message && <div className="invalid-feedback">{fieldErrors.message}</div>}
                  </div>
                  <div className="row">
                    <div className="col-md-4">
                      <div className="form-group">
                        <input
                          type="text"
                          id="name"
                          name="name"
                          className={`form-control ${fieldErrors.name ? "is-invalid" : ""}`}
                          placeholder="Name"
                          required
                          value={form.name}
                          onChange={handleChange}
                          disabled={status === "sending"}
                        />
                        {fieldErrors.name && <div className="invalid-feedback">{fieldErrors.name}</div>}
                      </div>
                    </div>
                    <div className="col-md-4">
                      <div className="form-group">
                        <input
                          type="text"
                          id="igname"
                          name="igname"
                          className={`form-control ${fieldErrors.igname ? "is-invalid" : ""}`}
                          placeholder="Instagram Username"
                          required
                          value={form.igname}
                          onChange={handleChange}
                          disabled={status === "sending"}
                        />
                        {fieldErrors.igname && <div className="invalid-feedback">{fieldErrors.igname}</div>}
                      </div>
                    </div>
                    <div className="col-md-4">
                      <div className="form-group">
                        <input
                          type="email"
                          id="email"
                          name="email"
                          className={`form-control ${fieldErrors.email ? "is-invalid" : ""}`}
                          placeholder="Email"
                          required
                          value={form.email}
                          onChange={handleChange}
                          disabled={status === "sending"}
                        />
                        {fieldErrors.email && <div className="invalid-feedback">{fieldErrors.email}</div>}
                      </div>
                    </div>
                  </div>
                  <Button type="submit" className="btn btn-custom btn-lg" disabled={status === "sending"}>
                    {status === "sending" && (
                      <>
                        <Spinner as="span" animation="border" size="sm" className="me-2" role="status" aria-hidden="true" />
                        Sending&hellip;
                      </>
                    )}
                    {status === "sending" ? null : "Submit"}
                  </Button>
                </form>
              )}
            </div>
          </div>
          <div className="col-md-3 col-md-offset-1 contact-info">
            <div className="contact-item">
              <h3>Booking Info</h3>
              <p>
                <span>
                  <i className="fa fa-map-marker"></i> Address
                </span>
                {props.data ? props.data.address : "loading"}
              </p>
            </div>
            <div className="contact-item">
              <p>
                <span>
                  <i className="fa fa-phone"></i> Phone
                </span>{" "}
                {props.data ? props.data.phone : "loading"}
              </p>
            </div>
            <div className="contact-item">
              <p>
                <span>
                  <i className="fa fa-envelope-o"></i> Email
                </span>{" "}
                {props.data ? props.data.email : "loading"}
              </p>
            </div>
            <div className="contact-item media-kit">
              <h3>Media Kit</h3>
              <p>
                Full press kit for media, promo and booking requests.
              </p>
              <a
                className="btn-pill btn-pill-yellow"
                href="/media/DJ_Avalanche_Press_Kit_2026.zip"
                download
              >
                <i className="fa fa-download"></i> Download Press Kit
              </a>
            </div>
          </div>
          <div className="col-md-12">
            <div className="row">
              <div className="social">
                <ul>
                  <li>
                    <a href={props.data ? props.data.facebook : "/"}>
                      <i className="fa fa-facebook"></i>
                    </a>
                  </li>
                  <li>
                    <a href={props.data ? props.data.twitter : "/"}>
                      <i className="fa fa-twitter"></i>
                    </a>
                  </li>
                  <li>
                    <a href={props.data ? props.data.youtube : "/"}>
                      <i className="fa fa-youtube"></i>
                    </a>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
