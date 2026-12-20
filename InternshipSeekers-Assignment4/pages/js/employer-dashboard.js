document.addEventListener('DOMContentLoaded', async function () {
  const request = async (url, options = {}) => {
    const response = await fetch(url, { credentials: 'same-origin', ...options });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Request failed.');
    return result;
  };

  const companyTitle = document.getElementById('company-title');
  const companySummary = document.getElementById('company-summary');
  const rolesList = document.getElementById('employer-internships');
  const candidateList = document.getElementById('candidate-list');
  const message = document.getElementById('internship-message');
  const pricingSummary = document.getElementById('employer-ad-pricing');
  const internshipForm = document.getElementById('internship-form');
  const internshipFormPanel = document.getElementById('internship-form-panel');
  const employerApplications = document.getElementById('employer-applications');
  const employerApplicationsStatus = document.getElementById('employer-applications-status');

  let adPlans = [];
  let advertisingContactEmail = '';

  const formatDate = (value) => {
    if (!value) return 'Not specified';
    const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
    return Number.isNaN(date.getTime()) ? 'Not specified' : date.toLocaleDateString();
  };

  const formatInternshipDate = (dateValue, monthValue) => {
    if (dateValue) return formatDate(dateValue);
    if (!monthValue) return 'Not specified';
    const date = new Date(`${monthValue}-01T00:00:00`);
    return Number.isNaN(date.getTime())
      ? 'Not specified'
      : date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  };

  const renderRole = (job) => {
    const card = document.createElement('article');
    card.className = 'internship-card';

    const row = document.createElement('div');
    row.className = 'job-row';

    const title = document.createElement('h3');
    title.className = 'job-title';
    title.textContent = job.title;

    if (job.imageUrl) {
      const image = document.createElement('img');
      image.className = 'employer-internship-image';
      image.src = job.imageUrl;
      image.alt = `${job.title} internship`;
      image.loading = 'lazy';
      image.onerror = () => image.remove();
      card.append(image);
    }

    const info = document.createElement('p');
    info.className = 'job-meta';
    info.textContent = `${(job.requiredSkills || []).join(', ')} · Semesters ${job.minSemester}–${job.maxSemester} · ${job.workMode} · ${job.location} · ${job.compensationText || 'Stipend not specified'}`;
    row.append(title, info);

    const dates = document.createElement('p');
    dates.className = 'job-meta';
    dates.textContent = `Internship start date: ${formatInternshipDate(job.startDate, job.startMonth)} · Internship end date: ${formatInternshipDate(job.endDate, job.endMonth)}`;

    const adStatus = document.createElement('span');
    adStatus.className = 'badge';

    const adIsActive = job.isFeatured
      && job.adStatus === 'approved'
      && (!job.adExpiresAt || new Date(job.adExpiresAt) > new Date());

    adStatus.textContent = adIsActive
      ? 'Featured advertisement active'
      : job.adStatus === 'approved' && job.adExpiresAt
        ? 'Advertisement period ended'
        : job.adStatus === 'pending'
          ? 'Advertisement request pending payment review'
          : job.adStatus === 'rejected'
            ? `Advertisement rejected${job.adRejectionReason ? `: ${job.adRejectionReason}` : ''}`
            : 'Regular listing · not advertised';

    const actions = document.createElement('div');
    actions.className = 'internship-actions employer-internship-actions';

    const advertise = document.createElement('button');
    advertise.type = 'button';
    advertise.className = 'button small';
    advertise.textContent = job.adStatus === 'pending'
      ? 'Advertisement request pending'
      : adIsActive
        ? 'Advertisement active'
        : job.adStatus === 'approved' && !job.adExpiresAt
          ? 'Advertisement approved'
          : job.adStatus === 'approved'
            ? 'Request another advertisement'
            : 'Request paid advertisement';

    advertise.disabled = job.adStatus === 'pending'
      || (job.adStatus === 'approved' && !job.adExpiresAt);

    const adRequestForm = document.createElement('form');
    adRequestForm.className = 'ad-request-form';
    adRequestForm.hidden = true;

    const instructions = document.createElement('p');
    instructions.className = 'job-meta';
    instructions.textContent = 'Complete payment using the instructions provided by InternshipSeekers, then enter your transaction reference and upload the receipt. An admin will review the receipt before approving or rejecting the featured placement. Your internship remains available for matching while this request is reviewed.';

    const referenceLabel = document.createElement('label');
    referenceLabel.textContent = 'Payment / transaction reference';

    const referenceInput = document.createElement('input');
    referenceInput.name = 'paymentReference';
    referenceInput.type = 'text';
    referenceInput.minLength = 3;
    referenceInput.maxLength = 160;
    referenceInput.required = true;
    referenceInput.placeholder = 'Enter the reference from your payment receipt';
    referenceLabel.append(referenceInput);

    const receiptLabel = document.createElement('label');
    receiptLabel.textContent = 'Payment receipt (JPEG, PNG, WebP, or PDF; up to 2 MB)';

    const receiptInput = document.createElement('input');
    receiptInput.name = 'paymentReceipt';
    receiptInput.type = 'file';
    receiptInput.accept = 'image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf';
    receiptInput.required = true;
    receiptLabel.append(receiptInput);

    const durationLabel = document.createElement('label');
    durationLabel.textContent = 'Advertisement duration and rate';

    const durationSelect = document.createElement('select');
    durationSelect.name = 'durationDays';
    durationSelect.required = true;

    adPlans.forEach((plan) => {
      const option = document.createElement('option');
      option.value = String(plan.durationDays);
      option.textContent = `${plan.durationDays} days · ${plan.currency} ${Number(plan.price).toLocaleString()}`;
      durationSelect.append(option);
    });

    durationLabel.append(durationSelect);

    const requestAd = document.createElement('button');
    requestAd.type = 'submit';
    requestAd.className = 'button small';
    requestAd.textContent = adPlans.length
      ? 'Submit request for admin approval'
      : 'Advertisement rates not configured';
    requestAd.disabled = adPlans.length === 0;

    const requestStatus = document.createElement('p');
    requestStatus.className = 'prototype-note';
    requestStatus.setAttribute('role', 'status');

    adRequestForm.append(instructions);

    if (adPlans.length) {
      adRequestForm.append(durationLabel, referenceLabel, receiptLabel, requestAd);
    } else {
      const ratesNotice = document.createElement('p');
      ratesNotice.className = 'job-meta';
      ratesNotice.textContent = 'Fixed-duration packages are not configured yet. Contact the administrator for available rates.';
      adRequestForm.append(ratesNotice);
    }

    if (advertisingContactEmail) {
      const contact = document.createElement('a');
     contact.href =
  `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(advertisingContactEmail)}&su=${encodeURIComponent('Custom internship advertisement duration')}`;
contact.target = '_blank';
contact.rel = 'noopener noreferrer';
      contact.textContent = `Contact ${advertisingContactEmail} for a longer or custom duration`;
      adRequestForm.append(contact);
    }

    adRequestForm.append(requestStatus);

    advertise.addEventListener('click', () => {
      adRequestForm.hidden = !adRequestForm.hidden;
      if (!adRequestForm.hidden) referenceInput.focus();
    });

    adRequestForm.addEventListener('submit', async (event) => {
      event.preventDefault();

      const paymentReference = referenceInput.value.trim();
      const receiptFile = receiptInput.files?.[0];

      if (!receiptFile) {
        requestStatus.textContent = 'Upload the payment receipt to continue.';
        return;
      }

      if (receiptFile.size > 2 * 1024 * 1024) {
        requestStatus.textContent = 'The receipt must be 2 MB or smaller.';
        return;
      }

      requestAd.disabled = true;
      requestStatus.textContent = 'Sending the request to the admin…';

      try {
        const receiptDataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
          reader.onerror = () => reject(new Error('Could not read the receipt file.'));
          reader.readAsDataURL(receiptFile);
        });

        const result = await request(
          `../../api/employer/internships/${encodeURIComponent(job._id)}/advertise`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              paymentReference,
              durationDays: Number(durationSelect.value),
              receipt: {
                fileName: receiptFile.name,
                mimeType: receiptFile.type,
                data: receiptDataUrl
              }
            })
          }
        );

        message.textContent = result.message;
        window.location.reload();
      } catch (error) {
        requestStatus.textContent = error.message;
        requestAd.disabled = false;
      }
    });

    actions.append(advertise);

    if (job.adStatus !== 'pending' && job.adStatus !== 'approved') {
      actions.append(adRequestForm);
    }

    const removeListing = document.createElement('button');
    removeListing.type = 'button';
    removeListing.className = 'button small secondary';
    removeListing.textContent = 'Remove internship';

    removeListing.addEventListener('click', async () => {
      const confirmed = window.confirm(
        `Remove “${job.title}” from the site? It will disappear from browsing, matching, and saved internships. Existing student applications will remain in application history.`
      );

      if (!confirmed) return;

      removeListing.disabled = true;

      try {
        const result = await request(
          `../../api/employer/internships/${encodeURIComponent(job._id)}`,
          { method: 'DELETE' }
        );
        message.textContent = result.message;
        window.location.reload();
      } catch (error) {
        message.textContent = error.message;
        removeListing.disabled = false;
      }
    });

    actions.append(removeListing);
    card.append(row, dates, adStatus, actions);
    rolesList.append(card);
  };

  function renderApplications(applications) {
    employerApplications.replaceChildren();

    if (!applications.length) {
      employerApplicationsStatus.textContent = 'No student applications have been received yet.';
      return;
    }

    employerApplicationsStatus.textContent = `${applications.length} application(s) received.`;

    applications.forEach((application) => {
      const student = application.studentId;
      const job = application.internshipId;
      const card = document.createElement('article');
      card.className = 'candidate-card card';

      const title = document.createElement('h3');
      title.textContent = student?.fullName
        || [student?.firstName, student?.lastName].filter(Boolean).join(' ')
        || 'Student applicant';

      const internshipTitle = document.createElement('p');
      internshipTitle.className = 'muted';
      internshipTitle.textContent = `Applied for: ${job?.title || 'Internship listing'}`;

      const details = document.createElement('p');
      details.textContent = [
        student?.email,
        student?.university,
        student?.degree,
        student?.semester ? `Semester ${student.semester}` : '',
        student?.cgpa != null ? `CGPA ${student.cgpa}` : ''
      ].filter(Boolean).join(' · ');

      const skills = document.createElement('p');
      skills.textContent = `Skills: ${(student?.skills || [])
        .map((skill) => typeof skill === 'string' ? skill : skill.name)
        .filter(Boolean)
        .join(', ') || 'Not provided'}`;

      card.append(title, internshipTitle, details, skills);

      const links = document.createElement('div');
      links.className = 'internship-actions';

    if (student?.email) {
  const email = document.createElement('a');
  email.className = 'button small secondary';
  email.href = `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(student.email)}`;
  email.target = '_blank';
  email.rel = 'noopener noreferrer';
  email.textContent = 'Contact student';
  links.append(email);
}

      for (const [label, value] of [
        ['LinkedIn', student?.linkedinUrl],
        ['Portfolio', student?.portfolioUrl],
        ['GitHub', student?.githubUrl]
      ]) {
        try {
          const url = new URL(value || '');
          if (!['http:', 'https:'].includes(url.protocol)) continue;

          const link = document.createElement('a');
          link.className = 'button small secondary';
          link.href = url.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = label;
          links.append(link);
        } catch (error) {
          // Skip absent or invalid profile links.
        }
      }

      card.append(links);

      const statusLine = document.createElement('p');
      statusLine.className = 'job-meta';
      statusLine.textContent = `Application status: ${application.status}`;
      card.append(statusLine);

      if (application.status !== 'withdrawn') {
        const controls = document.createElement('div');
        controls.className = 'internship-actions';

        const select = document.createElement('select');
        select.setAttribute('aria-label', `Update status for ${title.textContent}`);

        for (const value of ['reviewing', 'shortlisted', 'rejected']) {
          const option = document.createElement('option');
          option.value = value;
          option.textContent = value[0].toUpperCase() + value.slice(1);
          option.selected = application.status === value;
          select.append(option);
        }

        const update = document.createElement('button');
        update.type = 'button';
        update.className = 'button small';
        update.textContent = 'Update status';

        update.addEventListener('click', async () => {
          update.disabled = true;

          try {
            const result = await request(
              `../../api/employer/applications/${encodeURIComponent(application._id)}/status`,
              {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: select.value })
              }
            );

            statusLine.textContent = `Application status: ${result.application.status}`;
            employerApplicationsStatus.textContent = result.message;
          } catch (error) {
            employerApplicationsStatus.textContent = error.message;
          } finally {
            update.disabled = false;
          }
        });

        controls.append(select, update);
        card.append(controls);
      }

      employerApplications.append(card);
    });
  }

  try {
    const [profileResult, rolesResult, matchesResult, adPlansResult, applicationsResult] =
      await Promise.all([
        request('../../api/employer/profile'),
        request('../../api/employer/internships'),
        request('../../api/employer/matches'),
        request('../../api/employer/advertisement-plans'),
        request('../../api/employer/applications')
      ]);

    adPlans = adPlansResult.plans || [];
    advertisingContactEmail = adPlansResult.contactEmail || '';

    pricingSummary.replaceChildren();
    pricingSummary.append(document.createTextNode(
      adPlans.length
        ? `Featured ad packages: ${adPlans.map((plan) => `${plan.durationDays} days — ${plan.currency} ${Number(plan.price).toLocaleString()}`).join(' · ')}.`
        : 'No fixed-duration ad rates are currently available.'
    ));

   if (advertisingContactEmail) {
  pricingSummary.append(document.createTextNode(' '));

  const contact = document.createElement('a');
  contact.href =
    `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(advertisingContactEmail)}&su=${encodeURIComponent('Custom internship advertisement duration')}`;
  contact.target = '_blank';
  contact.rel = 'noopener noreferrer';
  contact.textContent = `Contact ${advertisingContactEmail} for a longer/custom duration.`;
  pricingSummary.append(contact);
}

    const company = profileResult.company;
    companyTitle.textContent = company.companyName || 'Company profile';
    companySummary.textContent = [
      company.contactName,
      company.industry,
      company.email,
      company.location
    ].filter(Boolean).join(' · ');

    rolesResult.internships.forEach(renderRole);
    renderApplications(applicationsResult.applications || []);

    if (!rolesResult.internships.length) {
      const emptyRoles = document.createElement('p');
      emptyRoles.className = 'empty-state';
      emptyRoles.textContent = 'You have not posted an internship yet.';
      rolesList.append(emptyRoles);
    }

    matchesResult.matches.forEach((match) => {
      const student = match.studentId;
      if (!student) return;

      const card = document.createElement('article');
      card.className = 'card candidate-card';

      const title = document.createElement('h3');
      title.textContent = student.fullName || 'Student';

      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = `${match.matchScore}% match · ${match.internshipId?.title || 'Internship'}`;

      const background = document.createElement('p');
      background.className = 'job-meta';
      background.textContent = `${student.degree || 'Degree not provided'} · ${student.university || 'University not provided'} · Semester ${student.semester || '—'} · CGPA ${student.cgpa ?? '—'}`;

      const skills = document.createElement('p');
      skills.textContent = `Skills: ${(student.skills || [])
        .map((skill) => typeof skill === 'string' ? skill : skill.name)
        .filter(Boolean)
        .join(', ') || 'Not provided'}`;

      const profile = document.createElement('details');
      const profileTitle = document.createElement('summary');
      profileTitle.textContent = 'View profile';

      const profileInfo = document.createElement('p');
      profileInfo.textContent = [
        student.email,
        student.experience ? `Experience: ${student.experience}` : '',
        student.graduationMonth ? `Graduation: ${student.graduationMonth}` : ''
      ].filter(Boolean).join(' · ') || 'No additional profile details';

      profile.append(profileTitle, profileInfo);

      const links = document.createElement('div');
      links.className = 'internship-actions';

      if (student.email) {
  const email = document.createElement('a');
  email.className = 'button small secondary';
  email.href = `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(student.email)}`;
  email.target = '_blank';
  email.rel = 'noopener noreferrer';
  email.textContent = 'Contact student';
  links.append(email);
}

      for (const [label, value] of [
        ['LinkedIn', student.linkedinUrl],
        ['GitHub', student.githubUrl],
        ['Portfolio', student.portfolioUrl]
      ]) {
        try {
          const url = new URL(value || '');
          if (!['http:', 'https:'].includes(url.protocol)) continue;

          const link = document.createElement('a');
          link.className = 'button small secondary';
          link.href = url.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = label;
          links.append(link);
        } catch (error) {
          // Skip absent or invalid profile links.
        }
      }

      card.append(title, badge, background, skills, profile, links);
      candidateList.append(card);
    });

    if (!matchesResult.matches.length) {
      const emptyMatches = document.createElement('p');
      emptyMatches.className = 'empty-state';
      emptyMatches.textContent = 'No student matches above 75% yet.';
      candidateList.append(emptyMatches);
    }
  } catch (error) {
    if (error.message.includes('log in') || error.message.includes('session')) {
      window.location.replace('login.html');
      return;
    }

    companySummary.textContent = error.message;
  }

  document.getElementById('open-internship-form').addEventListener('click', () => {
    internshipFormPanel.hidden = false;
    document.getElementById('role-title').focus();
  });

  document.getElementById('cancel-internship-form').addEventListener('click', () => {
    internshipForm.reset();
    internshipForm.elements.skillLevel.value = '1';
    internshipForm.elements.minSemester.value = '1';
    internshipForm.elements.maxSemester.value = '8';
    message.textContent = '';
    internshipFormPanel.hidden = true;
  });

  internshipForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const form = event.currentTarget;
    const minSemester = Number(form.elements.minSemester.value);
    const maxSemester = Number(form.elements.maxSemester.value);
    const startDate = form.elements.startDate.value;
    const endDate = form.elements.endDate.value;
    const requiredSkills = form.elements.skills.value
      .split(',')
      .map((skill) => skill.trim())
      .filter(Boolean);

    if (minSemester > maxSemester || !requiredSkills.length) {
      message.textContent = minSemester > maxSemester
        ? 'Maximum semester must be at least the minimum semester.'
        : 'Enter at least one required skill.';
      return;
    }

    if (startDate && endDate && endDate < startDate) {
      message.textContent = 'Internship end date must be on or after the start date.';
      form.elements.endDate.focus();
      return;
    }

    message.textContent = 'Posting internship and adding it to matching…';

    try {
      await request('../../api/employer/internships', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: form.elements.title.value.trim(),
          description: form.elements.description.value.trim(),
          category: form.elements.category.value,
          requiredSkills,
          requiredSkillLevel: Number(form.elements.skillLevel.value),
          degreeKeywords: form.elements.degrees.value
            .split(',')
            .map((degree) => degree.trim())
            .filter(Boolean),
          minSemester,
          maxSemester,
          minimumCgpa: form.elements.minCgpa.value === ''
            ? null
            : Number(form.elements.minCgpa.value),
          location: form.elements.location.value.trim(),
          workMode: form.elements.workMode.value,
          duration: form.elements.duration.value.trim(),
          sourceUrl: form.elements.sourceUrl.value.trim(),
          imageUrl: form.elements.imageUrl.value.trim(),
          stipend: form.elements.stipend.value === ''
            ? null
            : Number(form.elements.stipend.value),
          startDate,
          endDate,
          deadline: form.elements.deadline.value,
          experienceKeywords: form.elements.experience.value.trim()
        })
      });

      form.reset();
      form.elements.skillLevel.value = '1';
      form.elements.minSemester.value = '1';
      form.elements.maxSemester.value = '8';
      internshipFormPanel.hidden = true;
      message.textContent = 'Internship posted and sent for matching. You can request paid advertisement separately.';
      window.location.reload();
    } catch (error) {
      message.textContent = error.message;
    }
  });

  document.getElementById('clear-employer').textContent = 'Log out';
  document.getElementById('clear-employer').addEventListener('click', async () => {
    await fetch('../../api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin'
    });
    window.location.replace('login.html');
  });
});
